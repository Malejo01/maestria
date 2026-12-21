import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ALUMNA, DOCENTE, GRUPO_LENGUA, entrarComo, entrarConId, responderUna, sqlDeStaging } from './ayudas'

/**
 * O17 · Accesibilidad con axe-core en las pantallas que más se usan: el panel
 * del docente, la página del grupo, una pregunta del cuestionario y los
 * resultados (WCAG 2.1 A y AA).
 *
 * P8: falla también con lo `moderate` (antes, sólo `serious` y `critical`); lo
 * `minor` se anota en el reporte de la prueba, con dónde está. Y se audita en
 * claro y en oscuro (el chip de avance no llegaba a 4,5:1 sólo en oscuro), la
 * alumna a 390 px y con la pregunta ya respondida ("Siguiente").
 */
const FALLAN = new Set(['critical', 'serious', 'moderate'])

async function auditar(page: Page, pantalla: string) {
  const { violations } = await new AxeBuilder({ page })
    // P8: también las buenas prácticas de axe (landmarks, títulos): ahí estaba
    // el <main> duplicado detrás del cuestionario.
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
    // El botón de Next en desarrollo no es parte de la app.
    .exclude('nextjs-portal')
    .analyze()
  const detalle = (v: (typeof violations)[number]) =>
    `${v.impact} · ${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} → ${n.html.slice(0, 140)}`).slice(0, 4).join(' | ')}`
  const graves = violations.filter((v) => FALLAN.has(String(v.impact))).map(detalle)
  const leves = violations.filter((v) => !FALLAN.has(String(v.impact))).map(detalle)
  if (leves.length) test.info().annotations.push({ type: `axe minor (${pantalla})`, description: leves.join(' || ') })
  if (process.env.AXE_DETALLE) console.log(`[${pantalla}] ` + [...graves, ...leves].join(' || '))
  expect.soft(graves, `${pantalla}: problemas de accesibilidad`).toEqual([])
}

const MODOS = ['claro', 'oscuro'] as const

async function ponerModo(page: Page, modo: (typeof MODOS)[number]) {
  await page.evaluate((m) => localStorage.setItem('maestria-tema', m), modo)
}

for (const modo of MODOS) {
  test(`docente (${modo}): el panel y la página del grupo`, async ({ page }) => {
    await entrarComo(page, DOCENTE)
    await ponerModo(page, modo)
    for (const ruta of ['/teacher', '/teacher?seccion=alumnos', '/teacher?seccion=materias', '/teacher?seccion=tareas', `/teacher/grupos/${GRUPO_LENGUA.id}`]) {
      await page.goto(ruta)
      await page.waitForLoadState('networkidle')
      await auditar(page, `${modo} ${ruta}`)
    }
  })
}

/**
 * La primera tarea que la alumna puede abrir en /aulas (no depende de un título: la limpieza de staging y los
 * otros recorridos las crean y las borran). Si no tiene ninguna, el test se saltea diciendo por qué.
 */
/**
 * El recorrido de bienvenida («Primeros pasos», «Paso 1 de 3») es modal: mientras está, el resto de la página es
 * aria-hidden (ni un listitem ni el <h1> se ven por rol). Se saltea si aparece.
 */
async function saltearPrimerosPasos(page: Page) {
  const saltar = page.getByRole('button', { name: 'Saltear', exact: true })
  // El recorrido aparece un rato después de cargar (tras hidratar): se le da tiempo antes de dar por hecho que no hay.
  await saltar.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {})
  if (await saltar.isVisible().catch(() => false)) await saltar.click()
}

async function abrirPrimeraTarea(page: Page) {
  await saltearPrimerosPasos(page)
  const tarjeta = page
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { level: 3 }) })
    .filter({ has: page.locator('button:not([disabled])') })
    .first()
  const hay = await tarjeta.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false)
  test.skip(!hay, 'La alumna de staging no tiene ninguna tarea disponible en /aulas (no se siembra a mano)')
  await tarjeta.locator('button:not([disabled])').first().click()
}

for (const modo of MODOS) {
  test(`alumna (${modo}, 390 px): una pregunta, respondida, y los resultados`, async ({ page }) => {
    test.setTimeout(180_000)
    await page.setViewportSize({ width: 390, height: 844 })
    await entrarComo(page, ALUMNA)
    await ponerModo(page, modo)
    await page.goto('/aulas')
    await abrirPrimeraTarea(page)
    const empezado = page.getByText('Tenés un cuestionario empezado')
    await expect(empezado.or(page.getByText(/^1\/\d+$/))).toBeVisible({ timeout: 15_000 })
    if (await empezado.isVisible()) {
      await page.getByRole('button', { name: 'Empezar de nuevo' }).click()
      await page.getByRole('button', { name: 'Sí, empezar de nuevo' }).click()
    }
    await expect(page.getByText(/^1\/\d+$/)).toBeVisible()
    await auditar(page, `${modo} pregunta`)

    // Respondida: aparece "Siguiente" (con el mouse encima, como queda al tocar "Verificar").
    const radio = page.getByRole('radio').first()
    if (await radio.isVisible().catch(() => false)) await radio.click()
    else await page.locator('input[inputmode="decimal"], input[inputmode="text"], textarea').first().fill('1')
    await page.getByRole('button', { name: 'Verificar' }).click()
    await expect(page.getByRole('button', { name: /Siguiente|Ver resultados/ })).toBeVisible()
    await page.getByRole('button', { name: /Siguiente|Ver resultados/ }).hover()
    await auditar(page, `${modo} pregunta respondida`)
    await page.getByRole('button', { name: /Siguiente|Ver resultados/ }).click()

    const guardado = page.getByText('Guardado', { exact: true })
    // Se responde mientras esté la barra de avance del cuestionario: en los resultados ya no está
    // (el contador "2/10" no sirve: la nota de los resultados se escribe igual).
    const contador = page.getByRole('progressbar', { name: 'Avance del cuestionario' })
    for (let i = 0; i < 40 && (await contador.isVisible().catch(() => false)); i++) await responderUna(page)
    await expect(guardado).toBeVisible()
    await auditar(page, `${modo} resultados`)
  })
}

/**
 * AL2 · Todas las rutas principales de los cuatro contextos, a 390 y 1280 px
 * (claro). Incluye las reglas de landmarks (`landmark-one-main`,
 * `landmark-no-duplicate-main`), que ya entran por la etiqueta `best-practice`
 * de `auditar`.
 */
/** Irina (seed de staging): /sign-in/dev lista sólo doce usuarios y ella puede quedar afuera. */
const ID_DOCENTE = 'stg-user-0008'
/** Docente de prueba del humo AL4 (@staging.invalid): su grupo tiene lugar. */
const ID_HUMO = 'stg-al4-humo'
const ANCHOS = [390, 1280] as const

const VISITANTE = ['/', '/profes', '/precios', '/ayuda', '/probar', '/sign-in']
const ALUMNO = ['/aulas', '/practicar', '/history', '/autodidacta']
const DOCENTE_RUTAS = [
  '/teacher',
  '/teacher?seccion=alumnos',
  '/teacher?seccion=materias',
  '/teacher?seccion=tareas',
  `/teacher/grupos/${GRUPO_LENGUA.id}`,
  '/teacher/alumnos/stg-demo-sofia',
  '/cuenta/avisos',
  '/teacher/banco',
  '/teacher/importar',
  '/teacher/correcciones',
]

for (const ancho of ANCHOS) {
  test(`AL2 visitante (${ancho} px): todas las rutas públicas`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 844 })
    for (const ruta of VISITANTE) {
      await page.goto(ruta)
      await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
      await auditar(page, `AL2 visitante ${ancho} ${ruta}`)
    }
  })

  test(`AL2 invitado (${ancho} px): /aulas tras unirse con un código`, async ({ browser }) => {
    const contexto = await browser.newContext({ viewport: { width: ancho, height: 844 } })
    const page = await contexto.newPage()
    // El grupo de Irina puede estar en su cupo: se usa el grupo de la docente de prueba del humo (e2e/al4-humo.spec.ts), con lugar.
    const sql = await sqlDeStaging()
    const [g] = (await sql`SELECT join_code FROM classrooms WHERE teacher_id = ${ID_HUMO} AND status = 'open' ORDER BY id DESC LIMIT 1`) as { join_code: string }[]
    const codigo = g?.join_code ?? GRUPO_LENGUA.codigo
    await page.goto(`/aula/${codigo}`)
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
    await auditar(page, `AL2 invitado ${ancho} /aula/[codigo] (pantalla de unirse)`)
    await page.getByRole('textbox').first().fill(`E2E · Invitado AL2 ${ancho}`)
    await page.getByRole('button', { name: /Entrar/ }).first().click()
    const sinLugar = page.getByText(/no tiene lugar para alumnos nuevos/)
    const entro = await Promise.race([
      page.waitForURL(/\/aulas/, { timeout: 30_000 }).then(() => true),
      sinLugar.waitFor({ timeout: 30_000 }).then(() => false),
    ])
    // El grupo puede estar en su cupo (p. ej. sin correr antes e2e/al4-humo.spec.ts): se omite a la vista, no pasa en verde.
    if (!entro) await contexto.close()
    test.skip(!entro, 'Grupo sin lugar: /aulas del invitado no se probó (correr antes e2e/al4-humo.spec.ts)')
    const id = ((await (await page.request.get('/api/student/viewer')).json()) as { id: string }).id
    try {
      await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
      await saltearPrimerosPasos(page)
      // Se audita con la pantalla dibujada: tras entrar, `networkidle` puede llegar con la página todavía en blanco (sin <h1>).
      await expect(page.getByRole('heading', { level: 1, name: 'Mis tareas' })).toBeVisible({ timeout: 30_000 })
      await auditar(page, `AL2 invitado ${ancho} /aulas`)
    } finally {
      // Limpieza, aunque la auditoría falle: el invitado sale del grupo (lo quita la docente).
      const docente = await browser.newContext()
      const pd = await docente.newPage()
      await entrarConId(pd, g ? ID_HUMO : ID_DOCENTE)
      await pd.request.delete(`/api/teacher/alumnos/${encodeURIComponent(id)}`)
      await docente.close()
      await contexto.close()
    }
  })

  test(`AL2 alumna (${ancho} px): rutas, cuestionario abierto y resultados`, async ({ page }) => {
    test.setTimeout(240_000)
    await page.setViewportSize({ width: ancho, height: 844 })
    await entrarComo(page, ALUMNA)
    for (const ruta of ALUMNO) {
      await page.goto(ruta)
      await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
      await auditar(page, `AL2 alumna ${ancho} ${ruta}`)
    }
    await page.goto('/aulas')
    await abrirPrimeraTarea(page)
    const empezado = page.getByText('Tenés un cuestionario empezado')
    await expect(empezado.or(page.getByText(/^1\/\d+$/))).toBeVisible({ timeout: 15_000 })
    if (await empezado.isVisible()) {
      await page.getByRole('button', { name: 'Empezar de nuevo' }).click()
      await page.getByRole('button', { name: 'Sí, empezar de nuevo' }).click()
    }
    await expect(page.getByText(/^1\/\d+$/)).toBeVisible()
    await auditar(page, `AL2 alumna ${ancho} cuestionario abierto`)
    // LS207 · El motor remonta toda la pregunta al cambiar de número (`key` en quiz-engine.tsx: es a propósito, así no se
    // arrastra lo elegido). Un `isVisible` instantáneo o un click justo después de «Siguiente» podía caer sobre la pregunta
    // vieja, que se desmontaba, y esperaba 20 s a un botón que ya no volvía. Se recorre por número de pregunta y, antes de
    // responder cada una, se espera a que el contador diga que ya es esa.
    const total = Number(((await page.getByText(/^1\/\d+$/).first().textContent()) ?? '').split('/')[1])
    expect(total).toBeGreaterThan(0)
    for (let n = 1; n <= total; n++) {
      await expect(page.getByText(`${n}/${total}`, { exact: true }).first()).toBeVisible()
      const radio = page.getByRole('radio').first()
      const campo = page.locator('input[inputmode="decimal"], input[inputmode="text"], textarea').first()
      await radio.or(campo).first().waitFor({ state: 'visible' })
      if (await radio.isVisible()) await radio.click()
      else await campo.fill('1')
      await page.getByRole('button', { name: 'Verificar' }).click()
      // En la última pregunta el botón es «Ver resultados».
      await page.getByRole('button', { name: n === total ? 'Ver resultados' : 'Siguiente', exact: true }).click()
    }
    await expect(page.getByText('Guardado', { exact: true })).toBeVisible()
    await auditar(page, `AL2 alumna ${ancho} resultados`)
  })

  test(`AL2 docente (${ancho} px): todas las rutas`, async ({ page }) => {
    test.setTimeout(240_000)
    await page.setViewportSize({ width: ancho, height: 844 })
    await entrarConId(page, ID_DOCENTE)
    await page.goto('/')
    for (const ruta of DOCENTE_RUTAS) {
      await page.goto(ruta)
      await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
      await auditar(page, `AL2 docente ${ancho} ${ruta}`)
    }
  })
}
