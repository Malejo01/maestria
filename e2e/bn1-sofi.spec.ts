import { expect, test, type Page } from '@playwright/test'
import { cobroDelPedido, entrarConId, marca, sqlDeStaging } from './ayudas'
import { esperarHidratacion } from './az-ayudas'
import { AUTODIDACTA, MI_PROGRESO, NAVEGACION, RESULTADOS } from '../lib/textos'
import { BASE } from './base'

/**
 * BN1 · Sofi, alumna con cuenta y SIN grupo, con una materia de «Me preparo solo», en el celular (390 × 844) y con
 * TODA la IA simulada (USD 0).
 *
 *   1. BJ3: la barra de abajo dice «Mis materias · Practicar · Mi progreso» (no «Mis tareas»)
 *   2. BJ7: el diagnóstico y la práctica de su materia no llevan nota: «N de M bien», sin porcentaje, sin «x/10», sin Aprobado
 *   3. BJ7: en «Mi progreso» ve esa práctica sin nota
 *
 * BK7: `/aulas` la manda a «Mis materias» (salvo con ?codigo) y «Mi progreso» cuenta sus intentos como «Prácticas hechas». Los textos salen de lib/textos.ts.
 * Hace falta `npm run dev:staging` y la base de staging (`.env.staging.local`).
 *
 *   npx playwright test e2e/bn1-sofi.spec.ts --reporter=line
 *
 * Datos «E2E BN1»: una alumna `stg-bn1-sofi-<sufijo>`, su materia y sus intentos; se borran al final.
 * NOTA: el producto exige declarar que se es mayor de 18 para «Me preparo solo»; el spec la hace por la API como lo haría la
 * pantalla (la edad de la persona del recorrido no se modela).
 */
const VIEWPORT = { width: 390, height: 844 }
const SUFIJO = Date.now().toString(36)
const SOFI_ID = `stg-bn1-sofi-${SUFIJO}`
const MATERIA = `E2E BN1 · Biología ${marca()}`
const UNIDADES = [
  { name: 'Unidad 1: La célula', topics: [{ name: 'Estructura de la célula' }, { name: 'Membrana y transporte' }, { name: 'Organelas' }] },
  { name: 'Unidad 2: Genética', topics: [{ name: 'ADN y genes' }, { name: 'Herencia mendeliana' }, { name: 'Mutaciones' }] },
]

test.use({ viewport: VIEWPORT, locale: 'es-AR' })

/** Las rutas con un modelo detrás: lo que no tenga simulación cae acá, se anota y NO llega al servidor. */
const RUTAS_DE_IA = [
  '**/api/generate-quiz',
  '**/api/curriculum/parse-program',
  '**/api/autodidacta/*/trabajo-practico',
  '**/api/quiz/pista',
  '**/api/quiz/grade-short-answer',
  '**/api/quiz/revancha',
  '**/api/explain-error',
  '**/api/ayuda/como-hago',
  '**/api/teacher/**',
]

function preguntas(temas: { id: string; name: string }[], cantidad: number) {
  return Array.from({ length: cantidad }, (_, i) => {
    const t = temas[i % temas.length]
    return {
      id: `bn1-${i + 1}`,
      type: 'multiple_choice',
      topic: t.id,
      topicName: t.name,
      question: `Pregunta ${i + 1}: sobre «${t.name}». ¿Cuál es la respuesta correcta?`,
      options: ['Respuesta correcta', 'Respuesta errada uno', 'Respuesta errada dos', 'Respuesta errada tres'],
      correctAnswer: 0,
      explanation: 'Es la respuesta correcta.',
    }
  })
}

async function simular(page: Page) {
  const sinSimular: string[] = []
  for (const patron of RUTAS_DE_IA) {
    await page.route(patron, async (ruta) => {
      sinSimular.push(`${ruta.request().method()} ${new URL(ruta.request().url()).pathname}`)
      await ruta.abort('blockedbyclient')
    })
  }
  const pedidos: { questionCount: number; autodidactaTipo?: string }[] = []
  await page.route('**/api/generate-quiz', async (ruta) => {
    const pedido = ruta.request().postDataJSON() as { topics?: { id: string; name: string }[]; questionCount?: number; autodidactaTipo?: string; teacherProgramId?: number }
    const cantidad = Number(pedido.questionCount) || 5
    pedidos.push({ questionCount: cantidad, autodidactaTipo: pedido.autodidactaTipo })
    const cobro = await cobroDelPedido(pedido, { userId: SOFI_ID }) // CS2: el diagnóstico trae el cobro firmado (CQ1)
    await ruta.fulfill({ json: { questions: preguntas(pedido.topics?.length ? pedido.topics : [{ id: 'x', name: 'Tema' }], cantidad), ...(cobro ? { cobro } : {}) } })
  })
  return { sinSimular, pedidos }
}

async function preguntaNueva(page: Page, anterior: string): Promise<string> {
  const lugar = page.getByText(/Pregunta \d+: sobre «/).first()
  await expect.poll(async () => (await lugar.innerText().catch(() => '')) !== anterior, { timeout: 20_000, message: 'la pregunta siguiente no apareció' }).toBe(true)
  return lugar.innerText()
}

/** Diagnóstico: devolución al final. `acertar(i)` decide cada pregunta (0 = la primera). */
async function responderAlFinal(page: Page, cuantas: number, acertar: (i: number) => boolean) {
  let anterior = ''
  for (let i = 0; i < cuantas; i++) {
    anterior = await preguntaNueva(page, anterior)
    await page.getByRole('radio', { name: acertar(i) ? /Respuesta correcta/ : /Respuesta errada uno/ }).click()
    await page.getByRole('button', { name: i === cuantas - 1 ? 'Terminar' : 'Siguiente', exact: true }).click()
  }
}

/** Práctica: devolución en cada pregunta. */
async function responderConDevolucion(page: Page, cuantas: number, acertar: (i: number) => boolean) {
  let anterior = ''
  for (let i = 0; i < cuantas; i++) {
    anterior = await preguntaNueva(page, anterior)
    await page.getByRole('radio', { name: acertar(i) ? /Respuesta correcta/ : /Respuesta errada uno/ }).click()
    await page.getByRole('button', { name: /^(Verificar|Siguiente|Terminar)/ }).first().click()
    await page.getByRole('button', { name: /^(Siguiente|Ver resultados)$/ }).click({ timeout: 10_000 })
  }
}

/** Sin nota: ni porcentaje, ni «x/10», ni Aprobado/Desaprobado. */
function sinNota(texto: string, donde: string) {
  expect(texto, `${donde}: no lleva nota`).not.toMatch(/\d\s*%|\b\d+(?:[.,]\d+)?\s*\/\s*10\b|\bAprobado\b|\bDesaprobado\b|\bnota\s*:?\s*\d/i)
}

test('BN1 · Sofi: alumna con cuenta, sin grupo y con una materia propia: barra «Mis materias», práctica y progreso sin nota (IA simulada)', async ({ browser }) => {
  test.setTimeout(240_000)
  const sql = await sqlDeStaging()
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${SOFI_ID}, ${`${SOFI_ID}@staging.invalid`}, 'Sofi Prueba BN1', 'ALUMNO', true, NOW(), NOW())
  `
  const contexto = await browser.newContext({ baseURL: BASE, viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  const page = await contexto.newPage()
  try {
    const sim = await simular(page)
    await entrarConId(page, SOFI_ID)

    // Sofi: sin grupos, con una materia propia (por la misma API que usa la pantalla; BO2: sin declarar la edad).
    const fecha = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)
    const creada = await page.request.post('/api/autodidacta/materias', { data: { nombre: MATERIA, fechaExamen: fecha, unidades: UNIDADES, area: 'ciencias_naturales' } })
    expect(creada.ok(), await creada.text()).toBe(true)
    const { id: materiaId } = (await creada.json()) as { id: number }

    // ── 1 · BJ3: la barra ───────────────────────────────────────────────────
    await page.goto('/autodidacta')
    await expect(page.getByRole('heading', { name: MATERIA }).or(page.getByText(MATERIA).first())).toBeVisible({ timeout: 60_000 })
    const barra = page.locator('[data-barra-inferior]')
    await expect(barra).toBeVisible()
    await expect(barra.getByRole('link')).toHaveText([NAVEGACION.alumno.materias, NAVEGACION.alumno.practicar, NAVEGACION.alumno.progreso])
    await expect(barra.getByRole('link', { name: NAVEGACION.alumno.tareas })).toHaveCount(0)
    await expect(barra.getByRole('link', { name: NAVEGACION.alumno.materias })).toHaveAttribute('aria-current', 'page')

    // BK7: «Mis tareas» (/aulas) no tiene nada para ella: la lleva a «Mis materias»; con ?codigo se queda a escribir el código.
    await page.goto('/aulas')
    await page.waitForURL(/\/autodidacta(\?|$)/, { timeout: 60_000 })
    await page.goto('/aulas?codigo=1')
    await expect(page).toHaveURL(/\/aulas\?codigo=1/)

    // ── 2 · BJ7: diagnóstico y práctica de la materia, sin nota ─────────────
    await page.goto(`/autodidacta/${materiaId}`)
    await expect(page.getByRole('heading', { name: MATERIA, level: 1 })).toBeVisible({ timeout: 60_000 })
    await page.getByRole('button', { name: AUTODIDACTA.hacerDiagnostico }).click()
    // BX2: con cuenta y sin diagnóstico, «Practicá lo que quieras» va primero y su «Empezar» está deshabilitado hasta elegir: el del diagnóstico es el habilitado.
    await page.getByRole('button', { name: 'Empezar', exact: true }).and(page.locator(':enabled')).first().click()
    await expect(page.getByRole('radio').first()).toBeVisible({ timeout: 30_000 })
    const deDiagnostico = Math.max(5, UNIDADES.flatMap((u) => u.topics).length)
    expect(sim.pedidos[0]).toMatchObject({ autodidactaTipo: 'diagnostico', questionCount: deDiagnostico })
    await responderAlFinal(page, deDiagnostico, (i) => i % 2 === 0)
    await expect(page.getByText(RESULTADOS.practica.bien(3, deDiagnostico))).toBeVisible({ timeout: 30_000 })
    sinNota(await page.locator('body').innerText(), 'el resultado del diagnóstico')
    await page.getByRole('link', { name: AUTODIDACTA.verMiPlan }).click()

    const practicar = page.locator('[data-practicar-a-medida]')
    await practicar.scrollIntoViewIfNeeded()
    // Las casillas son controladas: tildar una antes de hidratar la página navegada se pierde y «Empezar» queda apagado.
    await esperarHidratacion(page)
    await practicar.getByRole('checkbox', { name: /^Unidad 1\b/ }).check()
    await practicar.getByRole('button', { name: AUTODIDACTA.practicar.cuantas(5), exact: true }).click()
    await practicar.getByRole('button', { name: AUTODIDACTA.practicar.empezar, exact: true }).click()
    await expect(page.getByRole('radio').first()).toBeVisible({ timeout: 30_000 })
    expect(sim.pedidos.at(-1)).toMatchObject({ autodidactaTipo: 'practica', questionCount: 5 })
    await responderConDevolucion(page, 5, (i) => i < 3)
    // «3 de 5 bien»: la cuenta de aciertos, sin porcentaje ni nota.
    await expect(page.getByText(RESULTADOS.practica.bien(3, 5))).toBeVisible({ timeout: 30_000 })
    sinNota(await page.locator('body').innerText(), 'el resultado de la práctica')
    await page.getByRole('link', { name: AUTODIDACTA.volverAMiPlan }).click()
    await expect(page.getByRole('heading', { name: MATERIA, level: 1 })).toBeVisible({ timeout: 30_000 })

    // ── 3 · En «Mi progreso» la ve sin nota ─
    await page.locator('[data-barra-inferior]').getByRole('link', { name: NAVEGACION.alumno.progreso }).click()
    await page.waitForURL(/\/history/, { timeout: 30_000 })
    await expect(page.getByRole('heading', { name: MI_PROGRESO.titulo, level: 1 })).toBeVisible({ timeout: 30_000 })
    // BX5: con materias propias la pestaña de entrada es «Mis materias»; la práctica suelta está en «Lo que hice».
    await page.getByRole('tab', { name: MI_PROGRESO.pestanas.historial }).click()
    await expect(page.getByText(RESULTADOS.practica.bien(3, 5)), 'la práctica de la materia propia, con su «N de M bien»').toBeVisible({ timeout: 30_000 })
    sinNota(await page.locator('main').innerText(), 'Mi progreso')
    // BK7: sus prácticas se cuentan aparte, como «Prácticas hechas», y no entran en «Intentos con nota».
    const resumen = page.getByRole('term').filter({ hasText: MI_PROGRESO.practicasHechas })
    await expect(resumen, 'el resumen dice «Prácticas hechas»').toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole('term').filter({ hasText: MI_PROGRESO.cuestionarios }), 'sin nada con nota, no hay «Intentos con nota»').toHaveCount(0)

    expect(sim.sinSimular, 'rutas de IA llamadas SIN simular (habrían gastado)').toEqual([])
  } finally {
    await contexto.close().catch(() => {})
    await sql`DELETE FROM quiz_attempts WHERE user_id = ${SOFI_ID}`.catch(() => {})
    await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${SOFI_ID}`.catch(() => {})
    await sql`DELETE FROM autodidacta_usos WHERE user_id = ${SOFI_ID}`.catch(() => {})
    await sql`DELETE FROM teacher_programs WHERE user_id = ${SOFI_ID}`.catch(() => {})
    await sql`DELETE FROM users WHERE id = ${SOFI_ID}`.catch(() => {})
  }
})
