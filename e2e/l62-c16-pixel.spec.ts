import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { GRUPO_LENGUA, contenido, entrarConId, simularGeneracion, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, idDelInvitado, sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'

/**
 * C16 · El píxel de Meta nunca se pide para un alumno ni para un invitado, aunque haya aceptado las cookies. Nada sale de la
 * máquina: todo pedido a Meta se intercepta. El último caso es el control: sin él, un servidor sin píxel dejaría todo en verde.
 *
 *   META_PIXEL_ID=1234567890 npm run dev:staging -- --port 3100
 *   E2E_META_PIXEL_ID=1234567890 E2E_BASE=http://localhost:3100 npx playwright test e2e/l62-c16-pixel.spec.ts --workers=1
 *
 * Escribe en staging: un invitado en el grupo de Lengua del seed y, para «Practicar <tema>», un docente `eqa-c16-…` con su materia,
 * su grupo y otro invitado. Todo se borra al terminar. Sin IA.
 */
test.skip(!/^\d{5,20}$/.test(process.env.E2E_META_PIXEL_ID ?? ''), 'Falta E2E_META_PIXEL_ID (el mismo META_PIXEL_ID ficticio del servidor).')

const A_META = /^https?:\/\/([^/]+\.)?(facebook\.com|facebook\.net)(\/|$)/
const ALUMNA_ID = 'stg-demo-sofia'
const UTM = 'utm_source=instagram&utm_medium=paid&utm_campaign=alumnos-2027-01&utm_content=prueba'
const invitados: string[] = []
const DOCENTE_ID = `eqa-c16-docente-${Date.now().toString(36)}`
const TEMA = 'Fracciones equivalentes'

async function preparar(context: BrowserContext): Promise<string[]> {
  const intentos: string[] = []
  await context.route(A_META, (route) => {
    intentos.push(route.request().url())
    return route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* stub */' })
  })
  await context.addCookies([{ name: 'maestria_cookies', value: 'si', url: BASE }])
  await sinPrimeraVez(context)
  return intentos
}

/** Abre la ruta, comprueba que se dibujó (sobre un error tampoco habría píxel) y que no se pidió nada a Meta. */
async function sinPixel(page: Page, intentos: string[], ruta: string) {
  const res = await page.goto(ruta)
  expect(res?.status(), ruta).toBe(200)
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('heading').first(), ruta).toBeVisible()
  expect(intentos, ruta).toEqual([])
}

async function codigoDelGrupo(): Promise<string> {
  const sql = await sqlDeStaging()
  const [g] = (await sql`SELECT join_code FROM classrooms WHERE id = ${GRUPO_LENGUA.id}`) as { join_code: string }[]
  return g?.join_code ?? GRUPO_LENGUA.codigo
}

test.afterAll(async () => {
  const sql = await sqlDeStaging()
  for (const id of invitados) await sql`DELETE FROM users WHERE id = ${id} AND is_guest = true`
  // Sus invitados, la materia (y con ella el grupo) y el docente; si ese caso no corrió, no hay nada.
  await borrarTodo(sql, DOCENTE_ID)
})

test('el portal del instituto y el ingreso de alumno, sin sesión y con las UTM de Meta', async ({ page, context }) => {
  const intentos = await preparar(context)
  await sinPixel(page, intentos, `/i/instituto-demo?${UTM}`)
  await sinPixel(page, intentos, `/sign-in?rol=alumno&${UTM}`)
  await sinPixel(page, intentos, `/sign-in?origen=meta&rol=alumno&callbackUrl=%2Fpreparar&${UTM}`)
})

test('el invitado: la página del código, sus grupos, practicar y /profes', async ({ page, context }) => {
  const intentos = await preparar(context)
  const codigo = await codigoDelGrupo()
  await sinPixel(page, intentos, `/aula/${codigo}?${UTM}`)

  const alta = await page.request.post('/api/classrooms/join', { data: { code: codigo, displayName: `eqa-c16 ${Date.now().toString(36)}` } })
  expect(alta.ok(), await alta.text()).toBe(true)
  invitados.push(await idDelInvitado(page))

  await sinPixel(page, intentos, `/aula/${codigo}?${UTM}`)
  await sinPixel(page, intentos, `/aulas?${UTM}`)
  await sinPixel(page, intentos, `/practicar?${UTM}`)
  // Y resolviendo: se abre la tarea del seed «Prueba M1 · sin conexión» (ya cargada: sin IA) hasta ver una pregunta.
  await page.goto(`/aulas?${UTM}`)
  await contenido(page).getByRole('listitem').filter({ hasText: 'Prueba M1' }).getByRole('button', { name: 'Empezar tarea' }).click()
  await expect(page.getByRole('button', { name: /^(Verificar|Siguiente|Terminar)/ }).first()).toBeVisible({ timeout: 60_000 })
  await page.waitForLoadState('networkidle')
  expect(intentos, 'resolviendo').toEqual([])
  await sinPixel(page, intentos, `/profes?${UTM}`)
  await expect(contenido(page).getByRole('button', { name: 'Aceptar' })).toHaveCount(0)
})

test('el invitado toca «Practicar <tema>» y practica', async ({ page, context, browser }) => {
  // El grupo del seed no muestra el botón: hace falta un grupo abierto cuya materia tenga temas.
  await crearDocente(await sqlDeStaging(), { id: DOCENTE_ID, nombre: 'eqa-c16 docente', modalidad: 'curso', planPago: true, nivelPlan: 3 })
  const delDocente = await browser.newContext({ baseURL: BASE })
  const docente = await delDocente.newPage()
  await entrarConId(docente, DOCENTE_ID)
  const materia = await docente.request.post('/api/teacher/programs', {
    data: {
      subjectName: 'eqa-c16 Matemática',
      units: [{ id: 'u1', name: 'Fracciones', topics: [{ id: 't1', name: TEMA }] }],
      pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '3er Año', complexity: 'media', assessmentStyle: 'Ejercicios.', methodology: 'Práctica guiada.' },
      nivel: 'Secundario',
      grado: '3er Año',
      createdFrom: 'manual',
    },
  })
  expect(materia.ok(), await materia.text()).toBe(true)
  const programaId = ((await materia.json()) as { program: { id: number } }).program.id
  const aula = await docente.request.post('/api/teacher/classrooms', { data: { teacherProgramId: programaId, name: 'eqa-c16 grupo' } })
  expect(aula.ok(), await aula.text()).toBe(true)
  const { join_code: codigo } = ((await aula.json()) as { classroom: { join_code: string } }).classroom
  await delDocente.close()

  const intentos = await preparar(context)
  const alta = await page.request.post('/api/classrooms/join', { data: { code: codigo, displayName: 'eqa-c16 practica' } })
  expect(alta.ok(), await alta.text()).toBe(true)
  await simularGeneracion(page)
  await sinPixel(page, intentos, `/aulas?${UTM}`)
  await contenido(page).locator(`[data-practicar-tema][title="${TEMA}"]`).click()
  await expect(page.getByText(/Pregunta de prueba 1/).first()).toBeVisible({ timeout: 60_000 })
  await page.getByRole('radio').first().click()
  await page.getByRole('button', { name: /^(Verificar|Siguiente)/ }).first().click()
  await page.waitForLoadState('networkidle')
  expect(intentos, 'practicando').toEqual([])
})

test('una alumna con sesión: practicar, su cuenta, el ingreso y /profes', async ({ page, context }) => {
  const intentos = await preparar(context)
  await entrarConId(page, ALUMNA_ID)
  await sinPixel(page, intentos, `/practicar?${UTM}`)
  await sinPixel(page, intentos, `/cuenta?${UTM}`)
  await sinPixel(page, intentos, `/sign-in?rol=alumno&${UTM}`)
  await sinPixel(page, intentos, `/profes?${UTM}`)
})

test('control: sin sesión, /profes con las UTM de Meta sí lo pide', async ({ page, context }) => {
  const intentos = await preparar(context)
  await page.goto(`/profes?${UTM}`)
  await expect.poll(() => intentos.some((u) => u.includes('connect.facebook.net/en_US/fbevents.js'))).toBe(true)
})
