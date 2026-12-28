import { expect, test, type Locator, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { contenido, IA_REAL, MODO_PRACTICO, sqlDeStaging } from './ayudas'
import { crearDocente, entrarDocente, simularGeneracionConStream } from './ar1-ayudas'
import { carpetaDeCapturas } from './capturas'
import { limpiarEqa, PREGUNTAS, sembrarPrograma, TEMA_CENTRO, TEMA_DISPERSION, type Sql } from './l11-datos'
import { BANCO_EN_ARMAR as T, MODO_Y_CANTIDAD, TEXTOS_SUELTOS } from '../lib/textos'

/**
 * L11-4 · El banco del programa como fuente al armar una tarea (C327–C333), sin IA (USD 0): toda generación se intercepta.
 *
 * Exige el server de staging con MAESTRIA_BANCO_DEL_PROGRAMA=1, MAESTRIA_BANCO_EN_ARMAR=1, MAESTRIA_INSTITUCIONES=1 y
 * MAESTRIA_INSTITUCIONES_CURSOS=1 (puestas al levantarlo, nunca en .env.local), y las migraciones 066, 071, 074, 076 y 080.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l11-banco-en-armar.spec.ts --workers=1
 *
 * Datos `eqa-` (e2e/l11-datos.ts), sembrados acá y borrados al final y al principio.
 */
const PREFIJOS = { guion: 'eqa-l11-', slug: 'eqal11' }
const SUFIJO = Date.now().toString(36)
const DOCENTE = `${PREFIJOS.guion}doc-${SUFIJO}`
const DOCENTE_COMUN = `${PREFIJOS.guion}comun-${SUFIJO}`
const CURSO = `eqa- Curso ${SUFIJO}`
const ENUNCIADOS = PREGUNTAS.map((p) => p.pregunta.question)
const RUTA_DEL_BANCO = '/api/teacher/banco-del-programa'

let sql: Sql
let programa: Awaited<ReturnType<typeof sembrarPrograma>>
let cursoId = 0

test.skip(IA_REAL, 'Este spec es sin IA: con BP_IA_REAL=1 no corre.')

test.beforeAll(async () => {
  sql = await sqlDeStaging()
  await limpiarEqa(sql, PREFIJOS)
  programa = await sembrarPrograma(sql, PREFIJOS, SUFIJO)
  await crearDocente(sql, { id: DOCENTE, nombre: 'Docente Prueba EQA instituto', modalidad: 'curso', planPago: true, nivelPlan: 3 })
  await crearDocente(sql, { id: DOCENTE_COMUN, nombre: 'Docente Prueba EQA común', modalidad: 'curso', planPago: true, nivelPlan: 3 })
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${programa.institucionId}, ${DOCENTE}, 'docente')`
  const [curso] = (await sql`
    INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre)
    VALUES (${programa.institucionId}, ${DOCENTE}, ${programa.programaId}, ${CURSO})
    RETURNING id
  `) as { id: number }[]
  cursoId = Number(curso.id)
})

test.afterAll(async () => {
  if (sql) await limpiarEqa(sql, PREFIJOS)
})

/** Las tareas guardadas de un caso se excluyen del banco en el siguiente: se borran antes de cada uno. */
test.beforeEach(async () => {
  await sql`DELETE FROM teacher_quizzes WHERE user_id = ${DOCENTE}`
})

async function materiasDeLaDocente(): Promise<number[]> {
  const filas = (await sql`SELECT id FROM teacher_programs WHERE user_id = ${DOCENTE} AND personal = FALSE`) as { id: number }[]
  return filas.map((f) => Number(f.id))
}

async function usoDeIA(userId: string): Promise<number> {
  const [f] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id = ${userId}`) as { n: number }[]
  return Number(f.n)
}

/** Cuenta los pedidos a la generación (interceptados o no). */
function vigilarGeneracion(page: Page) {
  const pedidos: { questionCount?: number }[] = []
  page.on('request', (r) => {
    if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/generate-quiz') pedidos.push(r.postDataJSON() as { questionCount?: number })
  })
  return pedidos
}

/** Tilda los dos temas (tocando la unidad) y abre «Generar la tarea». */
async function abrirElDialogo(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: /Unidad 1:/ }).first().click({ timeout: 60_000 })
  const generar = page.getByRole('button', { name: /^Generar la tarea/ })
  await expect(generar).toContainText('2 temas seleccionados')
  await generar.click()
  const dialogo = page.getByRole('dialog', { name: TEXTOS_SUELTOS.generarLaTarea })
  await expect(dialogo).toBeVisible()
  return dialogo
}

/** Entra, se asegura la materia del puente (la ruta es idempotente), abre Armar y el diálogo con los dos formatos elegidos. */
async function armarConElPrograma(page: Page): Promise<Locator> {
  await entrarDocente(page, DOCENTE)
  const res = await page.request.post(`/api/teacher/institucion/cursos/${cursoId}/materia`)
  expect(res.ok(), 'el puente necesita MAESTRIA_BANCO_EN_ARMAR=1 y las de instituciones').toBe(true)
  const { materiaId } = (await res.json()) as { materiaId: number }
  await page.goto(`/teacher?seccion=tareas&armar=1&materia=${materiaId}`)
  const dialogo = await abrirElDialogo(page)
  await expect(dialogo.locator('[data-banco-en-armar]')).toBeVisible()
  // El primer toque reemplaza al de defecto (BO4): primero «Verdadero o falso» y después se suma «Opción múltiple».
  await dialogo.getByRole('button', { name: MODO_Y_CANTIDAD.cambiar, exact: true }).click()
  await dialogo.locator('[data-tipo-de-pregunta="true_false"]').click()
  await dialogo.locator('[data-tipo-de-pregunta="multiple_choice"]').click()
  await expect(dialogo.locator('[data-tipo-de-pregunta="true_false"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(dialogo.locator('[data-tipo-de-pregunta="multiple_choice"]')).toHaveAttribute('aria-pressed', 'true')
  await dialogo.getByRole('button', { name: MODO_Y_CANTIDAD.listoFormato, exact: true }).click()
  return dialogo
}

const cantidadDe = (dialogo: Locator) => dialogo.getByRole('spinbutton', { name: MODO_Y_CANTIDAD.cantidad })
const botonDelPie = (dialogo: Locator) => dialogo.locator('[data-pie-del-dialogo]').getByRole('button')

/** Cuántos enunciados de la fixture están en la revisión. */
async function enunciadosALaVista(page: Page): Promise<number> {
  const texto = await contenido(page).innerText()
  return ENUNCIADOS.filter((e) => texto.includes(e)).length
}

test('L11 · el puente desde «Mis cursos» crea la materia, abre Armar y un segundo clic no duplica', async ({ page }) => {
  test.setTimeout(180_000)
  await entrarDocente(page, DOCENTE)
  const armar = page.getByRole('button', { name: T.curso.armarDe(CURSO), exact: true })
  let primera = 0
  for (const vuelta of [1, 2]) {
    await page.goto('/teacher/institucion/cursos')
    await expect(armar, 'sin las variables del server no aparece el botón').toBeVisible({ timeout: 60_000 })
    await expect(armar).toHaveText(T.curso.armar)
    await armar.click()
    await page.waitForURL(/\/teacher\?.*armar=1.*materia=\d+/, { timeout: 60_000 })
    const materiaId = Number(new URL(page.url()).searchParams.get('materia'))
    if (vuelta === 1) primera = materiaId
    expect(materiaId).toBe(primera)
    expect(await materiasDeLaDocente(), `materias en la base tras el clic ${vuelta}`).toEqual([primera])
    await expect(page.getByRole('button', { name: /Unidad 1:/ }).first()).toBeVisible({ timeout: 60_000 })
    await expect(contenido(page).getByRole('heading', { name: programa.nombre }).first()).toBeVisible()
  }
  const [materia] = (await sql`SELECT programa_compartido_id, personal FROM teacher_programs WHERE id = ${primera}`) as { programa_compartido_id: number; personal: boolean }[]
  expect(materia).toEqual({ programa_compartido_id: programa.programaId, personal: false })
})

test('L11 · «Mezcla» con 10: las 10 son del banco, sin llamar a la IA ni anotar uso', async ({ page }) => {
  test.setTimeout(180_000)
  const usoAntes = await usoDeIA(DOCENTE)
  const pedidos = vigilarGeneracion(page)
  await page.route('**/api/generate-quiz', (ruta) => ruta.abort())
  const dialogo = await armarConElPrograma(page)
  await expect(dialogo.getByRole('radio', { name: new RegExp(`^${T.mezcla.titulo}`) })).toHaveAttribute('aria-checked', 'true')
  await cantidadDe(dialogo).fill('10')
  await expect(dialogo.getByText(T.reparto(10, 0), { exact: true })).toBeVisible()
  const revisar = botonDelPie(dialogo)
  await expect(revisar).toHaveText(T.revisar(10))
  await expect(revisar).not.toHaveAttribute('aria-disabled', 'true')
  await revisar.click()

  await expect(page.getByRole('heading', { name: /^Revisá y aprobá \(10\)/ })).toBeVisible({ timeout: 120_000 })
  await expect.poll(() => enunciadosALaVista(page), { message: 'las 10 de la revisión son de la fixture del banco', timeout: 30_000 }).toBe(10)
  expect(pedidos, 'ninguna llamada a /api/generate-quiz').toEqual([])
  expect(await usoDeIA(DOCENTE), 'ninguna fila nueva en ai_usage_log').toBe(usoAntes)
})

test('L11 · «Solo del banco» con 20: avisa, bloquea «Generar» y «Bajar a 12» deja 12', async ({ page }) => {
  test.setTimeout(180_000)
  const usoAntes = await usoDeIA(DOCENTE)
  const pedidos = vigilarGeneracion(page)
  await page.route('**/api/generate-quiz', (ruta) => ruta.abort())
  const dialogo = await armarConElPrograma(page)
  await dialogo.getByRole('radio', { name: new RegExp(`^${T.solo.titulo}`) }).click()
  await cantidadDe(dialogo).fill('20')

  await expect(dialogo.getByText(T.noAlcanza(12, 20), { exact: true })).toBeVisible()
  await expect(botonDelPie(dialogo)).toHaveAttribute('aria-disabled', 'true')
  await expect(dialogo.locator('#motivo-generar')).toHaveText(T.motivoNoAlcanza)

  await dialogo.getByRole('button', { name: T.bajarA(12), exact: true }).click()
  await expect(cantidadDe(dialogo)).toHaveValue('12')
  await expect(dialogo.getByText(T.reparto(12, 0), { exact: true })).toBeVisible()
  await expect(botonDelPie(dialogo)).not.toHaveAttribute('aria-disabled', 'true')
  expect(pedidos).toEqual([])
  expect(await usoDeIA(DOCENTE)).toBe(usoAntes)
})

test('L11 · «Mezcla» con 15: una sola llamada a la IA, por las 3 que faltan', async ({ page }) => {
  test.setTimeout(180_000)
  const usoAntes = await usoDeIA(DOCENTE)
  const pedidos = vigilarGeneracion(page)
  await simularGeneracionConStream(page)
  const dialogo = await armarConElPrograma(page)
  await cantidadDe(dialogo).fill('15')
  await expect(dialogo.getByText(T.hay(12), { exact: true })).toBeVisible()
  await expect(dialogo.getByText(T.reparto(12, 3), { exact: true })).toBeVisible()
  // El segundo enfoque es el práctico (el rótulo cambia según el área de la materia).
  await dialogo.getByRole('radiogroup', { name: T.enfoqueDeLaIA }).getByRole('radio').nth(1).click()
  await expect(dialogo.getByRole('radiogroup', { name: T.enfoqueDeLaIA }).getByRole('radio', { name: MODO_PRACTICO })).toHaveAttribute('aria-checked', 'true')
  await expect(botonDelPie(dialogo)).not.toHaveAttribute('aria-disabled', 'true')
  await botonDelPie(dialogo).click()

  await expect(page.getByRole('heading', { name: /^Revisá y aprobá \(15\)/ })).toBeVisible({ timeout: 120_000 })
  await expect.poll(() => enunciadosALaVista(page), { timeout: 30_000 }).toBe(12)
  await expect(contenido(page).getByText('Pregunta de prueba 3:', { exact: false }).first()).toBeVisible()
  expect(pedidos.map((p) => p.questionCount), 'una sola llamada, por las que faltan').toEqual([3])
  expect(await usoDeIA(DOCENTE), 'la IA está simulada').toBe(usoAntes)
})

test('L11 · la docente sin programa compartido no ve «De dónde salen las preguntas»', async ({ page }) => {
  test.setTimeout(180_000)
  await entrarDocente(page, DOCENTE_COMUN)
  const creada = await page.request.post('/api/teacher/programs', {
    data: {
      subjectName: `eqa- Materia común ${SUFIJO}`,
      units: [{ id: 'u1', name: 'eqa- Unidad común', topics: [{ id: 't1', name: TEMA_CENTRO }, { id: 't2', name: TEMA_DISPERSION }] }],
      pedagogyProfile: { level: 'Superior', degree: 'eqa- Profesorado ficticio', academicYear: '2', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con ejemplos.' },
      nivel: 'Superior',
      grado: '2',
      createdFrom: 'manual',
    },
  })
  expect(creada.ok(), await creada.text()).toBe(true)
  const materiaId = ((await creada.json()) as { program: { id: number } }).program.id
  await page.goto(`/teacher?seccion=tareas&armar=1&materia=${materiaId}`)
  // La pantalla pregunta por el banco; se espera la respuesta antes de afirmar que no hay bloque.
  const consulta = page.waitForResponse((r) => new URL(r.url()).pathname === RUTA_DEL_BANCO, { timeout: 90_000 })
  const dialogo = await abrirElDialogo(page)
  expect(await (await consulta).json()).toEqual({ disponible: false })
  await expect(cantidadDe(dialogo)).toBeVisible()
  await expect(dialogo.locator('[data-banco-en-armar]')).toHaveCount(0)
  await expect(dialogo.getByText(T.titulo)).toHaveCount(0)
})

async function sinGravesNiDesborde(page: Page, dialogo: Locator, donde: string) {
  await dialogo.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined))))
  const { violations } = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.impact} · ${v.id}`), `${donde}: axe`).toEqual([])
  const pagina = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect(pagina.ancho, `${donde}: la página desborda`).toBeLessThanOrEqual(pagina.visible)
  const desbordados = await dialogo.evaluate((el) =>
    [el, ...el.querySelectorAll('.overflow-y-auto')].filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => `${n.tagName} ${n.scrollWidth}>${n.clientWidth}`),
  )
  expect(desbordados, `${donde}: el diálogo desborda`).toEqual([])
}

for (const [ancho, alto] of [[390, 844], [1280, 800]]) {
  test(`L11 · a ${ancho} px: el diálogo sin axe grave ni desborde`, async ({ page }) => {
    test.setTimeout(180_000)
    await page.setViewportSize({ width: ancho, height: alto })
    await page.route('**/api/generate-quiz', (ruta) => ruta.abort())
    const dialogo = await armarConElPrograma(page)
    const captura = (nombre: string) => page.screenshot({ path: carpetaDeCapturas(`l11/${nombre}-${ancho}.png`) })

    await cantidadDe(dialogo).fill('15')
    await expect(dialogo.getByText(T.reparto(12, 3), { exact: true })).toBeVisible()
    await sinGravesNiDesborde(page, dialogo, `${ancho} · mezcla`)
    await captura('mezcla')

    await dialogo.getByRole('radio', { name: new RegExp(`^${T.solo.titulo}`) }).click()
    await cantidadDe(dialogo).fill('20')
    await expect(dialogo.getByRole('button', { name: T.bajarA(12), exact: true })).toBeVisible()
    await sinGravesNiDesborde(page, dialogo, `${ancho} · solo sin alcanzar`)
    await captura('no-alcanza')
  })
}
