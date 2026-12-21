import AxeBuilder from '@axe-core/playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { aparece, entrarConId, sqlDeStaging, capturaCompleta } from './ayudas'
import { BASE, esperarHidratacion, hacerLaTarea, invitadoEnElGrupo, TEMAS } from './az-ayudas'
import { borrarTodo, crearDocente } from './ar1-ayudas'
import { carpetaDeCapturas } from './capturas'
import { INGRESO } from '../lib/textos'

/**
 * LS156 · Mirar en pantalla lo que ninguna tanda recorrió: informe a la familia, «Esta semana» y la ficha, /sign-in
 * (429, error de red, paso del código, un solo bloque legal), /cuenta/avisos y la barra tras «Cómo das clases».
 * A 390 y 1280, en claro y oscuro. Saca capturas a docs/capturas/ls156/, corre axe y mide el desborde horizontal;
 * no falla por hallazgos: los junta en hallazgos.json para el informe.
 *
 *   npx playwright test e2e/ls156-mirar.spec.ts --workers=1 --output=<carpeta>
 *
 * Datos ficticios con ids `stg-ls156-…`, borrados al final. Necesita `npm run dev:staging` en :3000.
 */
const CARPETA = carpetaDeCapturas('ls156')
const SUFIJO = Date.now().toString(36)
const DOCENTE = `stg-ls156-curso-${SUFIJO}`
const PARTICULAR = `stg-ls156-part-${SUFIJO}`
const ANCHOS = [390, 1280] as const
const MODOS = ['claro', 'oscuro'] as const
const GRAVES = new Set(['critical', 'serious'])
type Hallazgo = { pantalla: string; ancho: number; modo: string; tipo: string; detalle: string }
const hallazgos: Hallazgo[] = []
const notas: string[] = []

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

/** Foto, axe y desborde de la pantalla tal como está, en los dos modos (y a los anchos dados). */
async function ver(page: Page, nombre: string, opciones: { anchos?: readonly number[]; alto?: number; sinAxe?: boolean; preparar?: (p: Page) => Promise<void> } = {}) {
  for (const ancho of opciones.anchos ?? ANCHOS) {
    await page.setViewportSize({ width: ancho, height: opciones.alto ?? (ancho < 600 ? 844 : 800) })
    await page.waitForTimeout(300)
    if (opciones.preparar) await opciones.preparar(page)
    for (const modo of MODOS) {
      await ponerModo(page, modo)
      await capturaCompleta(page, `${CARPETA}/${nombre}-${ancho}-${modo}.png`)
      const desborde = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }))
      if (desborde.sw > desborde.cw + 1) hallazgos.push({ pantalla: nombre, ancho, modo, tipo: 'desborde', detalle: `scrollWidth ${desborde.sw} > ${desborde.cw}` })
      if (opciones.sinAxe) continue
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).exclude('nextjs-portal').analyze()
      for (const v of violations) {
        hallazgos.push({
          pantalla: nombre,
          ancho,
          modo,
          tipo: `axe ${v.impact}`,
          detalle: `${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} → ${n.html.slice(0, 100)}`).slice(0, 3).join(' | ')}`,
        })
      }
    }
  }
}

function preguntas() {
  const claves = [['bien', 't1', 8], ['regular', 't2', 6], ['flojo', 't3', 6]] as const
  return claves.flatMap(([clave, id, total]) =>
    Array.from({ length: total }, (_, i) => ({
      id: `ls156-${clave}-${i + 1}`,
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

test.afterAll(() => {
  writeFileSync(`${CARPETA}/hallazgos.json`, JSON.stringify({ hallazgos, notas }, null, 2))
  console.log(`[LS156] ${hallazgos.length} hallazgos; ${hallazgos.filter((h) => GRAVES.has(h.tipo.replace('axe ', ''))).length} serios o críticos`)
  for (const h of hallazgos) console.log(`[LS156] ${h.pantalla} ${h.ancho} ${h.modo} · ${h.tipo} · ${h.detalle}`)
  for (const n of notas) console.log(`[LS156-NOTA] ${n}`)
})

test('LS156 · docente de curso: informe, Esta semana, ficha, avisos', async ({ page, browser }) => {
  test.setTimeout(1_200_000)
  const sql = await sqlDeStaging()
  const ids: string[] = []
  const contextos: BrowserContext[] = []
  try {
    await crearDocente(sql, { id: DOCENTE, nombre: 'Docente Prueba LS156', modalidad: 'curso', planPago: true, nivelPlan: 5 })
    await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => b.click())
    await page.goto('/')
    await entrarConId(page, DOCENTE)

    const temas = [{ id: 't1', name: TEMAS.bien }, { id: 't2', name: TEMAS.regular }, { id: 't3', name: TEMAS.flojo }]
    const materia = `E2E LS156 Matemática ${SUFIJO}`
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
    const aula = await page.request.post('/api/teacher/classrooms', { data: { teacherProgramId: programaId, name: `E2E LS156 1.º A ${SUFIJO}` } })
    expect(aula.ok(), await aula.text()).toBe(true)
    const { id: grupoId, join_code: codigo } = ((await aula.json()) as { classroom: { id: number; join_code: string } }).classroom
    const qs = preguntas()
    const quiz = await page.request.post('/api/teacher/quizzes', {
      data: { teacherProgramId: programaId, title: `E2E LS156 Tarea de fracciones ${SUFIJO}`, subjectName: materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: qs.length, questions: qs },
    })
    expect(quiz.ok(), await quiz.text()).toBe(true)
    const quizId = ((await quiz.json()) as { quiz: { id: number } }).quiz.id
    const asignada = await page.request.post(`/api/teacher/classrooms/${grupoId}/assignments`, { data: { teacherQuizId: quizId } })
    expect(asignada.ok(), await asignada.text()).toBe(true)

    const ana = await invitadoEnElGrupo(browser, codigo, 'Ana Prueba LS156')
    const beto = await invitadoEnElGrupo(browser, codigo, 'Beto Prueba LS156')
    contextos.push(ana.contexto, beto.contexto)
    ids.push(ana.id, beto.id)
    const pAna = await ana.contexto.newPage()
    await hacerLaTarea(pAna, materia)
    // Beto entra pero no hace nada: «ni entró» / «no practicó».

    // ── Informe a la familia de Ana ─────────────────────────────────────────
    const informe = await page.request.post(`/api/teacher/alumnos/${encodeURIComponent(ana.id)}/informes`, {
      data: { proximosPasos: 'Repasar la resta de fracciones.\nLeer 15 minutos por día.' },
    })
    expect(informe.ok(), await informe.text()).toBe(true)
    const rutaInforme = new URL(((await informe.json()) as { link: string }).link).pathname
    const familia = await browser.newContext({ baseURL: BASE })
    contextos.push(familia)
    const pf = await familia.newPage()
    await pf.goto(rutaInforme)
    await esperarHidratacion(pf)
    await ver(pf, 'informe-familia')
    await pf.goto('/informe/token-que-no-existe')
    await ver(pf, 'informe-familia-link-inexistente')

    // ── Docente: Hoy («Esta semana», tarjeta del lunes), Alumnos, ficha ──────
    await page.goto('/teacher')
    await esperarHidratacion(page)
    await page.waitForTimeout(1500)
    await ver(page, 'docente-hoy')
    await page.goto('/teacher?seccion=alumnos&vista=alumnos')
    await esperarHidratacion(page)
    await ver(page, 'docente-alumnos')
    await page.goto(`/teacher/alumnos/${encodeURIComponent(ana.id)}`)
    await esperarHidratacion(page)
    await ver(page, 'ficha-ana-con-practica')
    await page.goto(`/teacher/alumnos/${encodeURIComponent(beto.id)}`)
    await esperarHidratacion(page)
    await ver(page, 'ficha-beto-sin-practica')
    await page.goto(`/teacher/grupos/${grupoId}`)
    await esperarHidratacion(page)
    await ver(page, 'grupo-planilla')

    // El diálogo «Compartir informe» de la ficha, si está.
    await page.goto(`/teacher/alumnos/${encodeURIComponent(ana.id)}`)
    await esperarHidratacion(page)
    const compartir = page.getByRole('button', { name: /informe/i }).first()
    if (await aparece(compartir, 5_000)) {
      await compartir.click()
      await page.waitForTimeout(1000)
      await ver(page, 'ficha-compartir-informe')
      await page.keyboard.press('Escape')
    } else notas.push('Ficha: no encontré un botón con «informe» en el nombre.')

    // ── /cuenta/avisos ──────────────────────────────────────────────────────
    await page.goto('/cuenta/avisos')
    await esperarHidratacion(page)
    const interruptores = page.getByRole('switch')
    notas.push(`/cuenta/avisos: ${await interruptores.count()} elementos con role=switch.`)
    await ver(page, 'cuenta-avisos')
    if ((await interruptores.count()) > 0) {
      const primero = interruptores.first()
      const antes = await primero.getAttribute('aria-checked')
      await primero.click()
      await page.waitForTimeout(1200)
      notas.push(`/cuenta/avisos: el primer interruptor pasó de aria-checked=${antes} a ${await primero.getAttribute('aria-checked')} (estado guardado visible: ${(await page.getByRole('status').allInnerTexts()).join(' / ')}).`)
      await ver(page, 'cuenta-avisos-tras-apagar-uno')
      await primero.click()
      await page.waitForTimeout(800)
    }
  } finally {
    for (const c of contextos) await c.close().catch(() => {})
    await borrarTodo(sql, DOCENTE, ids)
  }
})

test('LS156 · barra tras guardar «Cómo das clases», sin recargar', async ({ page }) => {
  test.setTimeout(240_000)
  const sql = await sqlDeStaging()
  try {
    await crearDocente(sql, { id: PARTICULAR, nombre: 'Docente Prueba LS156 Particular', modalidad: 'particular' })
    await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => b.click())
    await page.goto('/')
    await entrarConId(page, PARTICULAR)
    for (const ancho of ANCHOS) {
      await page.setViewportSize({ width: ancho, height: ancho < 600 ? 844 : 800 })
      await sql`UPDATE users SET modalidad = 'particular' WHERE id = ${PARTICULAR}`
      await page.goto('/teacher')
      await esperarHidratacion(page)
      const barra = () => page.locator('nav a, header a, [role=tablist] [role=tab]').allInnerTexts()
      const antes = (await barra()).map((t) => t.trim()).filter(Boolean)
      await page.goto('/teacher?comoDasClases=1')
      await esperarHidratacion(page)
      const dialogo = page.getByRole('dialog')
      await expect(dialogo).toBeVisible({ timeout: 20_000 })
      await page.waitForTimeout(700)
      await ver(page, `como-das-clases-abierto-${ancho}`, { anchos: [ancho] })
      await dialogo.getByText('Doy clases en un curso').first().click()
      await page.waitForTimeout(300)
      const guardar = dialogo.getByRole('button', { name: /^(Guardar|Cambiar|Confirmar|Listo)/ }).last()
      notas.push(`Cómo das clases ${ancho}: botón para guardar = «${(await guardar.innerText()).trim()}».`)
      await guardar.click()
      await expect(dialogo).toHaveCount(0, { timeout: 20_000 })
      // Sin recargar: se lee la barra apenas se cierra y de nuevo a los 3 s.
      const justo = (await barra()).map((t) => t.trim()).filter(Boolean)
      await page.waitForTimeout(3000)
      const despues = (await barra()).map((t) => t.trim()).filter(Boolean)
      notas.push(`Barra ${ancho}: antes [${antes.join(' | ')}] · justo después [${justo.join(' | ')}] · a los 3 s [${despues.join(' | ')}].`)
      await ver(page, `barra-tras-guardar-${ancho}`, { anchos: [ancho], sinAxe: true })
    }
  } finally {
    await borrarTodo(sql, PARTICULAR)
  }
})

test('LS156 · /sign-in: legales, 429, error de red, paso del código', async ({ browser }) => {
  test.setTimeout(240_000)
  const contexto = await browser.newContext({ baseURL: BASE })
  const page = await contexto.newPage()
  try {
    await page.goto('/sign-in?rol=docente')
    await esperarHidratacion(page)
    const legales = await page.locator('a[href="/terminos"], a[href="/privacidad"]').evaluateAll((as) => as.filter((a) => (a as HTMLElement).offsetParent !== null).map((a) => a.getAttribute('href')))
    notas.push(`/sign-in: enlaces legales visibles = ${JSON.stringify(legales)} (se espera uno de /terminos y uno de /privacidad).`)
    await ver(page, 'sign-in-inicial')

    // La opción de email solo se ofrece con AUTH_RESEND_KEY y AUTH_EMAIL_FROM en el servidor (la válvula). Antes de decidir,
    // una positiva (el botón de Google ya está), para que el salteo dependa de la válvula y no del reloj.
    await expect(page.getByRole('button', { name: INGRESO.conGoogle })).toBeVisible()
    const abrirEmail = page.getByRole('button', { name: 'Entrar con mi email' })
    if (!(await abrirEmail.isVisible())) {
      test.info().annotations.push({ type: 'salteado', description: 'sin AUTH_RESEND_KEY / AUTH_EMAIL_FROM en el servidor (la válvula)' })
      return
    }
    await abrirEmail.click()
    await page.getByRole('textbox', { name: /Tu email/ }).fill('prueba@staging.invalid')
    await ver(page, 'sign-in-email-escrito')

    // 429
    await page.route('**/api/ingreso/codigo', (r) => r.fulfill({ status: 429, json: { error: 'limite' } }))
    await page.getByRole('button', { name: /Pedir|Enviar|código/i }).first().click()
    await page.waitForTimeout(800)
    await ver(page, 'sign-in-429')
    // Error de red
    await page.unroute('**/api/ingreso/codigo')
    await page.route('**/api/ingreso/codigo', (r) => r.abort('failed'))
    await page.getByRole('button', { name: /Pedir|Enviar|código/i }).first().click()
    await page.waitForTimeout(800)
    await ver(page, 'sign-in-sin-conexion')
    // Paso del código
    await page.unroute('**/api/ingreso/codigo')
    await page.route('**/api/ingreso/codigo', (r) => r.fulfill({ status: 200, json: { ok: true } }))
    await page.getByRole('button', { name: /Pedir|Enviar|código/i }).first().click()
    await expect(page.getByRole('textbox', { name: /Código que te llegó/ })).toBeVisible({ timeout: 15_000 })
    await page.waitForTimeout(600)
    await ver(page, 'sign-in-paso-del-codigo')
    // Código mal escrito
    await page.getByRole('textbox', { name: /Código que te llegó/ }).fill('123')
    await page.getByRole('button', { name: /^Entrar$/ }).click()
    await page.waitForTimeout(500)
    await ver(page, 'sign-in-codigo-invalido')
    // Código bien formado pero la red falla al entrar
    await page.route('**/api/auth/callback/**', (r) => r.abort('failed'))
    await page.getByRole('textbox', { name: /Código que te llegó/ }).fill('123456')
    await page.getByRole('button', { name: /^Entrar$/ }).click()
    await page.waitForTimeout(1500)
    await ver(page, 'sign-in-codigo-sin-conexion')
    notas.push(`Texto visible tras error de red en el código: ${(await page.locator('[role=alert], #ingreso-codigo-error, [id$="-error"]').allInnerTexts()).join(' / ')}`)
  } finally {
    await contexto.close()
  }
})
