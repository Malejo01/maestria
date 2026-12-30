import { expect, test, type Page } from '@playwright/test'
import { huellaDePregunta } from '../lib/banco-huella'
import { aptaParaElBanco, claveDeTema } from '../lib/programas-compartidos-banco'
import { numericSignature } from '../lib/question-dedup'
import { crearLectorDeEventos } from '../lib/stream-generacion'
import { AUTODIDACTA as T, BANCO_DEL_PROGRAMA } from '../lib/textos'
import { aparece, borrarAlumnaNueva, contenido, entrarConId, responderUna, sqlDeStaging } from './ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'

/**
 * L65-1 (H3) · Con el banco de un programa de Matemática de secundaria cargado, el diagnóstico y la práctica salen de él, SIN IA.
 *
 * Siembra en staging un programa ficticio `eqah3…` asignado al Instituto Demo, con 30 preguntas por tema, y una cuenta ficticia sin
 * pase. La cuenta entra por `/preparar?programa=…`, hace el diagnóstico y después la práctica de hoy. Se comprueba que cada enunciado
 * servido es de los sembrados y que `ai_usage_log` no suma ninguna fila suya. Todo se borra al terminar.
 *
 * Prueba el mecanismo, NO que el banco de producción alcance (eso es `scripts/cobertura-del-banco.ts`).
 * El servidor necesita MAESTRIA_BANCO_DEL_PROGRAMA=1: se comprueba antes de pedir nada, para que no llegue a la IA real.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l65-h3-banco-matematica.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const SUFIJO = Date.now().toString(36)
const SLUG = `eqah3${SUFIJO}`
const CREADO_POR = `eqa-h3-${SUFIJO}`
const CUENTA = `eqa-h3-alumna-${SUFIJO}`
const MATERIA = 'eqa-h3 Matemática 2.º año'
const UNIDAD = { id: 'u-1', name: 'Unidad 1: Álgebra y funciones' }
const TEMAS = ['Ecuaciones de primer grado', 'Función lineal']
const POR_TEMA = 30

/** 30 ejercicios distintos por tema, con los números cambiados (la firma numérica no deja repetir el mismo). */
function pregunta(tema: number, i: number) {
  const a = i + 2
  const b = 3 * i + 1
  const x = i + 3
  const valor = a * x + b
  const enunciado = tema === 0 ? `Resolvé la ecuación ${a}x + ${b} = ${valor}. ¿Cuánto vale x?` : `Si f(x) = ${a}x + ${b}, ¿cuánto vale f(${x})?`
  const buena = tema === 0 ? x : valor
  return {
    type: 'multiple_choice',
    question: enunciado,
    options: [String(buena), String(buena + 1), String(buena + 2), String(buena + 3)],
    correctAnswer: 0,
    explanation: tema === 0 ? `Se resta ${b} y se divide por ${a}: x = ${x}.` : `f(${x}) = ${a} por ${x} más ${b} = ${valor}.`,
  }
}
const SEMBRADAS = new Set(TEMAS.flatMap((_, t) => Array.from({ length: POR_TEMA }, (_, i) => pregunta(t, i).question)))

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>
let sql: Sql | undefined
let programaId = 0

test.beforeAll(async () => {
  sql = await sqlDeStaging()
  const [instituto] = (await sql`SELECT id FROM instituciones WHERE slug = 'instituto-demo'`) as { id: number }[]
  expect(instituto, 'falta el Instituto Demo (scripts/seed-staging-instituto-demo.ts)').toBeTruthy()
  const temario = [{ ...UNIDAD, topics: TEMAS.map((name, i) => ({ id: `u-1-t-${i + 1}`, name })) }]
  const [programa] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id)
    VALUES (${SLUG}, ${MATERIA}, '', 2, 'Secundario', ${JSON.stringify(temario)}::jsonb, 'publicado', ${CREADO_POR}, NOW(), ${instituto.id})
    RETURNING id
  `) as { id: number }[]
  programaId = programa.id
  for (const [t, tema] of TEMAS.entries()) {
    for (let i = 0; i < POR_TEMA; i++) {
      const p = pregunta(t, i)
      expect(aptaParaElBanco(p), p.question).toBeTruthy()
      await sql`
        INSERT INTO banco_programa_preguntas (programa_id, unidad_clave, tema_clave, tema_nombre, tipo, pregunta, huella, firma_numerica, verificacion, origen, modelo)
        VALUES (${programaId}, ${claveDeTema(UNIDAD.name)}, ${claveDeTema(tema)}, ${tema}, ${p.type}, ${JSON.stringify(p)}::jsonb,
                ${huellaDePregunta(p)}, ${numericSignature({ question: p.question, topic: claveDeTema(tema) })}, 'no_aplica', 'lote', ${CREADO_POR})
      `
    }
  }
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${CUENTA}, ${`${CUENTA}@staging.invalid`}, 'Alumna Prueba H3', 'ALUMNO', true, 'particular', NOW(), NOW())
  `
})

test.afterAll(async () => {
  if (!sql) return
  await borrarAlumnaNueva(CUENTA)
  await sql`DELETE FROM banco_programa_preguntas WHERE modelo = ${CREADO_POR}`
  await sql`DELETE FROM programas_compartidos WHERE creado_por = ${CREADO_POR}`
  const [resto] = (await sql`
    SELECT (SELECT COUNT(*) FROM users WHERE id = ${CUENTA})::int + (SELECT COUNT(*) FROM programas_compartidos WHERE creado_por = ${CREADO_POR})::int
      + (SELECT COUNT(*) FROM banco_programa_preguntas WHERE modelo = ${CREADO_POR})::int AS n
  `) as { n: number }[]
  expect(resto.n, 'quedaron datos sembrados').toBe(0)
})

async function iaEnCero(cuando: string) {
  const [r] = (await sql!`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id = ${CUENTA}`) as { n: number }[]
  expect(r.n, `${cuando}: hay filas en ai_usage_log (se generó con IA)`).toBe(0)
}

/** Los enunciados que llegaron por `/api/generate-quiz`. */
function enunciadosDe(cuerpo: string): string[] {
  const lector = crearLectorDeEventos()
  const eventos = [...lector.empujar(cuerpo), ...lector.cerrar()]
  return eventos.flatMap((e) => (e.tipo === 'pregunta' ? [String((e.pregunta as { question?: string }).question)] : []))
}

/** El servidor tiene el banco prendido: el admin ve la sección del banco de este programa. Sin eso no se pide nada. */
async function exigirBancoPrendido(page: Page) {
  await entrarConId(page, 'stg-admin-qa')
  await page.goto(`/admin/programas/${SLUG}`)
  await expect(page.getByRole('heading', { name: BANCO_DEL_PROGRAMA.titulo }), 'el servidor no tiene MAESTRIA_BANCO_DEL_PROGRAMA=1').toBeVisible({ timeout: 120_000 })
}

test('H3 · el diagnóstico y la práctica de Matemática salen del banco, sin IA', async ({ browser }) => {
  test.setTimeout(420_000)
  const admin = await browser.newContext({ baseURL: BASE })
  await exigirBancoPrendido(await admin.newPage())
  await admin.close()

  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  try {
    const page = await contexto.newPage()
    const cuerpos: string[] = []
    await page.route('**/api/generate-quiz', async (ruta) => {
      const real = await ruta.fetch()
      cuerpos.push(await real.text())
      await ruta.fulfill({ response: real })
    })
    const otrasDeIA: string[] = []
    await page.route(/\/api\/(explain-error|quiz\/(grade-short-answer|pista|revancha)|curriculum\/parse-program|ayuda\/como-hago)/, (ruta) => {
      otrasDeIA.push(new URL(ruta.request().url()).pathname)
      return ruta.abort('blockedbyclient')
    })
    await entrarConId(page, CUENTA)

    await page.goto(`/preparar?programa=${SLUG}`)
    await expect(page.getByText('¿Cuándo rendís?')).toBeVisible({ timeout: 90_000 })
    await esperarHidratacion(page) // antes de hidratar, la fecha escrita se pierde
    await page.getByLabel('Fecha del examen', { exact: true }).fill(new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10))
    await page.getByRole('button', { name: 'Empezar con el diagnóstico' }).click()
    await page.waitForURL(/\/autodidacta\/\d+/, { timeout: 150_000 })

    // ── El diagnóstico ────────────────────────────────────────────────────
    await expect.poll(() => cuerpos.length, { timeout: 90_000 }).toBeGreaterThan(0)
    const diagnostico = enunciadosDe(cuerpos[0])
    expect(diagnostico.length, 'el diagnóstico llegó sin preguntas').toBeGreaterThan(0)
    for (const e of diagnostico) expect(SEMBRADAS.has(e), `diagnóstico: «${e}» no es del banco`).toBe(true)
    await iaEnCero('después del diagnóstico')
    const verMiPlan = page.getByRole('link', { name: T.verMiPlan })
    for (let i = 0; i < 40 && !(await aparece(verMiPlan, 2_000)); i++) await responderUna(page)
    await expect(verMiPlan).toBeVisible()

    // ── La práctica de hoy (10) ───────────────────────────────────────────
    await verMiPlan.click() // como una persona: recargar enseguida podía cortar el guardado del diagnóstico
    await expect(page.getByRole('heading', { name: T.plan })).toBeVisible({ timeout: 60_000 })
    await esperarHidratacion(page)
    const antes = cuerpos.length
    await contenido(page).locator('[data-practica-de-hoy]').getByRole('button').first().click()
    await expect.poll(() => cuerpos.length, { timeout: 90_000 }).toBeGreaterThan(antes)
    const practica = enunciadosDe(cuerpos[cuerpos.length - 1])
    expect(practica).toHaveLength(10)
    for (const e of practica) expect(SEMBRADAS.has(e), `práctica: «${e}» no es del banco`).toBe(true)
    expect(practica.filter((e) => diagnostico.includes(e)), 'la práctica repite lo del diagnóstico').toEqual([])
    // La primera se ve en pantalla y se contesta.
    await responderUna(page)
    await iaEnCero('después de la práctica')
    expect(otrasDeIA, 'otras rutas de IA pedidas').toEqual([])
    console.log(`H3: diagnóstico ${diagnostico.length} preguntas, práctica ${practica.length}, todas del banco; ai_usage_log sin filas.`)
  } finally {
    await contexto.close()
  }
})
