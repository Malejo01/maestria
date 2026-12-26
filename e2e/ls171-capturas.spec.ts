import AxeBuilder from '@axe-core/playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { entrarConId, sqlDeStaging, capturaCompleta } from './ayudas'
import { BASE, esperarHidratacion, hacerLaTarea, invitadoEnElGrupo, TEMAS } from './az-ayudas'
import { borrarTodo, crearDocente } from './ar1-ayudas'
import { MAILS_DOCENTE } from '../lib/textos'
import { carpetaDeCapturas } from './capturas'

/**
 * LS171 · Mira en pantalla, contra :3000, lo que arregló LS171: un solo aviso en /cuenta/avisos, «Ver el tema sin datos» pegado al título
 * de «Cómo le va en cada tema», y el botón deshabilitado: el de siempre (apagado, con tokens) y el de entrar al grupo ANTES de hidratar
 * (`data-parece-habilitado`: deshabilitado por dentro, dibujado como habilitado). A 390 y 1280, claro y oscuro, con axe en cada una.
 * Capturas en docs/capturas/ls171/; datos `stg-ls171-…`, borrados al final. Necesita `npm run dev:staging` en :3000.
 *
 *   npx playwright test e2e/ls171-capturas.spec.ts --workers=1 --output=<carpeta>
 */
const CARPETA = carpetaDeCapturas('ls171')
const SUFIJO = Date.now().toString(36)
const DOCENTE = `stg-ls171-curso-${SUFIJO}`
const ANCHOS = [390, 1280] as const
const MODOS = ['claro', 'oscuro'] as const
const T = MAILS_DOCENTE.avisos
const GRAVES = new Set(['critical', 'serious'])
const medidas: Record<string, unknown> = {}
const axeGraves: string[] = []
mkdirSync(CARPETA, { recursive: true })

async function ponerModo(page: Page, modo: (typeof MODOS)[number]) {
  await page.evaluate((m) => {
    try {
      localStorage.setItem('maestria-tema', m)
    } catch {
      /* sin storage */
    }
    document.documentElement.setAttribute('data-theme', m)
  }, modo)
  await page.waitForTimeout(250)
}

/** Foto en los dos modos y axe de la pantalla tal como está (a los anchos pedidos). */
async function ver(page: Page, nombre: string, anchos: readonly number[] = ANCHOS, preparar?: (p: Page, ancho: number) => Promise<void>) {
  for (const ancho of anchos) {
    await page.setViewportSize({ width: ancho, height: ancho < 600 ? 844 : 800 })
    await page.waitForTimeout(300)
    if (preparar) await preparar(page, ancho)
    for (const modo of MODOS) {
      await ponerModo(page, modo)
      await capturaCompleta(page, `${CARPETA}/${nombre}-${ancho}-${modo}.png`)
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).exclude('nextjs-portal').analyze()
      for (const v of violations) {
        const linea = `${nombre} ${ancho} ${modo} · ${v.impact} · ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`
        if (GRAVES.has(String(v.impact))) axeGraves.push(linea)
        medidas.axe = [...((medidas.axe as string[] | undefined) ?? []), linea]
      }
    }
    await ponerModo(page, 'claro')
  }
}

function preguntas() {
  const claves = [['bien', 't1', 8], ['regular', 't2', 6], ['flojo', 't3', 6]] as const
  return claves.flatMap(([clave, id, total]) =>
    Array.from({ length: total }, (_, i) => ({
      id: `ls171-${clave}-${i + 1}`,
      type: 'multiple_choice',
      topic: id,
      topicName: TEMAS[clave],
      question: `${TEMAS[clave]} (${i + 1}): ¿cuál es la respuesta?`,
      options: ['Opción acertada', 'Opción errada uno', 'Opción errada dos', 'Opción errada tres'],
      correctAnswer: 0,
      explanation: 'Es la acertada.',
    })),
  )
}

const estilo = (loc: ReturnType<Page['locator']>) =>
  loc.evaluate((el) => {
    const c = getComputedStyle(el)
    return { fondo: c.backgroundColor, color: c.color, opacidad: c.opacity, deshabilitado: (el as HTMLButtonElement).disabled }
  })

test('LS171 · aviso único, «Ver el tema sin datos» y el botón deshabilitado', async ({ page, browser }) => {
  test.setTimeout(900_000)
  const sql = await sqlDeStaging()
  const ids: string[] = []
  const contextos: BrowserContext[] = []
  try {
    await crearDocente(sql, { id: DOCENTE, nombre: 'Docente Prueba LS171', modalidad: 'curso', planPago: true, nivelPlan: 5 })
    await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => b.click())
    await page.goto('/')
    await entrarConId(page, DOCENTE)

    // ── 1 · /cuenta/avisos: un solo aviso, no dos seguidos ──────────────────────────────
    await page.goto('/cuenta/avisos')
    await esperarHidratacion(page)
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible({ timeout: 30_000 })
    const visibles = {
      apagados: await page.getByText(T.apagados, { exact: true }).count(),
      apagadosDetalle: await page.getByText(T.apagadosDetalle, { exact: true }).count(),
      sinEmailVerificado: await page.getByText(T.sinEmailVerificado, { exact: true }).count(),
      sinEmailVerificadoCorto: await page.getByText(T.sinEmailVerificadoCorto, { exact: true }).count(),
    }
    medidas.avisosVisibles = visibles
    // Nunca el aviso corto del email junto con el de «mails apagados» (era el doble aviso de LS156).
    if (visibles.apagados > 0) expect(visibles.sinEmailVerificadoCorto, 'con los mails apagados no se repite el aviso del email').toBe(0)
    expect(visibles.sinEmailVerificado + visibles.sinEmailVerificadoCorto, 'el aviso del email aparece a lo sumo una vez').toBeLessThanOrEqual(1)
    await ver(page, 'cuenta-avisos')

    // ── 2 · La ficha de una alumna con un tema sin datos ────────────────────────────────
    const temas = [{ id: 't1', name: TEMAS.bien }, { id: 't2', name: TEMAS.regular }, { id: 't3', name: TEMAS.flojo }]
    const materia = `E2E LS171 Matemática ${SUFIJO}`
    const programa = await page.request.post('/api/teacher/programs', {
      data: {
        subjectName: materia,
        units: [{ id: 'u1', name: 'Unidad 1: Fracciones', topics: temas }],
        pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con ejemplos y práctica guiada.' },
        nivel: 'Secundario',
        grado: '1er Año',
        createdFrom: 'manual',
      },
    })
    expect(programa.ok(), await programa.text()).toBe(true)
    const programaId = ((await programa.json()) as { program: { id: number } }).program.id
    const aula = await page.request.post('/api/teacher/classrooms', { data: { teacherProgramId: programaId, name: `E2E LS171 1.º A ${SUFIJO}` } })
    expect(aula.ok(), await aula.text()).toBe(true)
    const { id: grupoId, join_code: codigo } = ((await aula.json()) as { classroom: { id: number; join_code: string } }).classroom
    const qs = preguntas()
    const quiz = await page.request.post('/api/teacher/quizzes', {
      data: { teacherProgramId: programaId, title: `E2E LS171 Tarea de fracciones ${SUFIJO}`, subjectName: materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: qs.length, questions: qs },
    })
    expect(quiz.ok(), await quiz.text()).toBe(true)
    const quizId = ((await quiz.json()) as { quiz: { id: number } }).quiz.id
    const asignada = await page.request.post(`/api/teacher/classrooms/${grupoId}/assignments`, { data: { teacherQuizId: quizId } })
    expect(asignada.ok(), await asignada.text()).toBe(true)
    const ana = await invitadoEnElGrupo(browser, codigo, 'Ana Prueba LS171')
    contextos.push(ana.contexto)
    ids.push(ana.id)
    await hacerLaTarea(await ana.contexto.newPage(), materia)

    await page.goto(`/teacher/alumnos/${encodeURIComponent(ana.id)}`)
    await esperarHidratacion(page)
    for (const ancho of ANCHOS) {
      await page.setViewportSize({ width: ancho, height: ancho < 600 ? 844 : 800 })
      await page.waitForTimeout(300)
      const pliegue = page.getByRole('button', { name: /^Ver (el tema|los \d+ temas) sin datos/ })
      await expect(pliegue).toBeVisible()
      const titulo = page.getByRole('heading', { name: 'Cómo le va en cada tema' })
      const cb = await pliegue.boundingBox()
      const tb = await titulo.boundingBox()
      medidas[`pliegue${ancho}`] = { texto: (await pliegue.innerText()).trim(), distanciaAlTitulo: cb && tb ? Math.round(cb.y - (tb.y + tb.height)) : null }
      // Pegado al título: antes de la lista de temas con datos, no al final de todo.
      const lista = page.locator('[data-temas-de-la-ficha]')
      if (await lista.count()) expect(cb!.y, 'el pliegue va arriba de la lista de temas').toBeLessThan((await lista.first().boundingBox())!.y)
      expect(cb!.y - (tb!.y + tb!.height), 'el pliegue queda cerca del título').toBeLessThan(200)
    }
    await ver(page, 'ficha-ver-el-tema-sin-datos')

    // ── 3 · Un botón deshabilitado de siempre: se ve apagado, con tokens ────────────────
    await page.goto('/teacher?seccion=materias')
    await esperarHidratacion(page)
    await page.getByRole('button', { name: 'Crear materia' }).first().click()
    const dialogo = page.getByRole('dialog', { name: 'Crear materia' })
    await expect(dialogo).toBeVisible({ timeout: 30_000 })
    const apagado = dialogo.getByRole('button', { name: 'Continuar' }).first()
    await expect(apagado).toHaveAttribute('aria-disabled', 'true')
    const estiloApagado = await estilo(apagado)
    medidas.botonDeshabilitado = { texto: 'Continuar (sin nivel elegido)', ...estiloApagado }
    expect(estiloApagado.opacidad, 'no es un botón a media opacidad').toBe('1')
    await ver(page, 'boton-deshabilitado')
    // Con un nivel y un año elegidos, el mismo botón se habilita y cambia de aspecto: el apagado se distingue.
    await dialogo.getByRole('button', { name: /Nivel Secundario/ }).click()
    await dialogo.getByRole('button', { name: '2do Año' }).click()
    await expect(apagado).toBeEnabled()
    await page.waitForTimeout(500) // la transición de color termina antes de medir
    const estiloActivo = await estilo(apagado)
    medidas.botonHabilitado = estiloActivo
    expect(estiloApagado.fondo, 'deshabilitado y habilitado no se ven igual').not.toBe(estiloActivo.fondo)
    await page.keyboard.press('Escape')

    // ── 4 · El botón de entrar al grupo ANTES de cargar (sin JavaScript): deshabilitado, pero dibujado como habilitado ─────
    const visitante = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 } })
    contextos.push(visitante)
    const sinJs = await visitante.newPage()
    await sinJs.route('**/*', (ruta) => (ruta.request().resourceType() === 'script' ? ruta.abort() : ruta.continue()))
    await sinJs.goto(`/aula/${codigo}`, { waitUntil: 'domcontentloaded' })
    const entrar = sinJs.locator('button[data-parece-habilitado]')
    await expect(entrar, 'el botón de entrar existe y trae la marca').toHaveCount(1, { timeout: 30_000 })
    const antes = await estilo(entrar)
    medidas.entrarAntesDeCargar = { texto: (await entrar.innerText()).trim(), ...antes }
    expect(antes.deshabilitado, 'por dentro está deshabilitado').toBe(true)
    expect(antes.opacidad, 'pero no se dibuja a media opacidad').toBe('1')
    await ver(sinJs, 'entrar-al-grupo-antes-de-cargar', ANCHOS)
    // Ya cargada: el mismo botón, ahora habilitado, con los mismos colores.
    const conJs = await visitante.newPage()
    await conJs.goto(`/aula/${codigo}`)
    await esperarHidratacion(conJs)
    const despues = conJs.getByRole('button', { name: (medidas.entrarAntesDeCargar as { texto: string }).texto })
    await expect(despues).toBeEnabled({ timeout: 30_000 })
    const e2 = await estilo(despues)
    medidas.entrarYaCargado = e2
    expect(antes.fondo, 'antes y después de cargar el botón tiene el mismo fondo').toBe(e2.fondo)
    expect(antes.color, 'y el mismo color de texto').toBe(e2.color)
    await ver(conJs, 'entrar-al-grupo-ya-cargado', [390])
    expect(axeGraves, 'axe: violaciones serias o críticas').toEqual([])
  } finally {
    writeFileSync(`${CARPETA}/medidas.json`, JSON.stringify(medidas, null, 2))
    for (const c of contextos) await c.close().catch(() => {})
    await borrarTodo(sql, DOCENTE, ids)
  }
})
