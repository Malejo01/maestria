import { mkdirSync, readFileSync } from 'node:fs'
import { expect, test, type Browser, type Page } from '@playwright/test'
import { firmarBaja } from '../lib/email/baja'
import { armarMail, type DatosDeMail } from '../lib/email/plantillas'
import { MAILS_DOCENTE } from '../lib/textos'
import { entrarConId, preguntasSimuladas, responderUna, simularGeneracion, sqlDeStaging } from './ayudas'

/**
 * BORRADOR · Tanda AI · AI6 — Los mails al docente, de punta a punta en staging.
 *
 *   1. docente nuevo (seed) con email de prueba entra y elige rol → bienvenida 1
 *   2. «día 2» sin materia → mail del día 2 (cron con fecha simulada)
 *   3. carga materia, arma tarea, suma alumno → «día 5» sin práctica → mail del día 5
 *   4. el alumno practica → «Tu alumno practicó»
 *   5. baja desde el link del mail → no llegan más de ese tipo (ni uno nuevo)
 *
 * Se verifica en `mails_enviados` (sqlDeStaging), no en una casilla: Resend acepta
 * `delivered@resend.dev` sin entregar. Cada mail se captura renderizando la
 * plantilla pura con `page.setContent` (docs/capturas/ai6-mails/): no hace falta
 * una página de vista previa.
 *
 * Preparación:
 *   npx tsx scripts/seed-staging-docente-nuevo.ts --env=staging      (imprime el id; uno por corrida: el spec lo deja como DOCENTE)
 *   $env:AI6_ID="aa4-docente-…"; npx playwright test e2e/ai6-mails.spec.ts
 * El servidor (`npm run dev:staging`) tiene que tener MAESTRIA_MAILS_ACTIVOS=1,
 * AUTH_RESEND_KEY, AUTH_EMAIL_FROM, CRON_SECRET y la migración 054 en staging.
 * El docente se manda a `delivered@resend.dev` (único destino que la puerta deja
 * pasar fuera de producción real), o a AI6_EMAIL si el servidor tiene
 * MAESTRIA_MAILS_DESTINO_PRUEBA.
 *
 * SUPUESTOS (programador-ai todavía no escribió nada; ajustar acá, en CONFIG):
 *   - tabla `mails_enviados` con columnas user_id, tipo, clave, estado, motivo, creado_el; y una
 *     preferencia/baja por (user_id, tipo) en `preferencias_mail` (CONFIG.baja).
 *   - ruta `GET /api/cron/mails-docente?ahora=<ISO>` con `Authorization: Bearer
 *     $CRON_SECRET`; `ahora` sólo se respeta fuera de producción.
 *   - la página de baja aplica la baja al abrirse el link (si pide un clic, ajustar el test 5).
 */
const CONFIG = {
  tipos: {
    bienvenida1: 'bienvenida_1' as const,
    bienvenida2: 'bienvenida_2' as const,
    bienvenida3: 'bienvenida_3' as const,
    semanal: 'semanal' as const,
    practico: 'practico' as const,
  },
  cronRuta: process.env.AI6_CRON_RUTA ?? '/api/cron/mails-docente',
  parametroDeFecha: process.env.AI6_CRON_FECHA ?? 'ahora',
  baja: { rutaPublica: '/avisos-mail/baja' },
}

const ID = process.env.AI6_ID ?? ''
const EMAIL = process.env.AI6_EMAIL ?? 'delivered@resend.dev'
const DIR = process.env.AI6_DIR ?? 'docs/capturas/ai6-mails'

test.describe.configure({ mode: 'serial' })
test.skip(!ID, 'Falta AI6_ID (un docente recién creado en staging con el seed)')

function variable(nombre: string): string {
  // Lo que se pasa en el entorno del comando manda (el servidor de staging lo recibió igual).
  if (process.env[nombre]) return process.env[nombre]!
  return readFileSync('.env.staging.local', 'utf8').match(new RegExp(`^${nombre}=(.*)$`, 'm'))?.[1]?.replace(/^["']|["']$/g, '') ?? ''
}

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>
let sql: Sql
let valvulaAbierta = false
let existiaElEmail = false

/** Filas de mails_enviados del docente, por tipo. */
async function enviados(tipo?: string) {
  const filas = (await sql`SELECT tipo FROM mails_enviados WHERE user_id = ${ID} AND estado = 'enviado'`) as { tipo: string }[]
  return tipo ? filas.filter((f) => f.tipo === tipo) : filas
}

/** Los envíos que fallaron (las omisiones no se registran: no hay fila). */
async function conError() {
  const filas = (await sql`SELECT tipo, motivo FROM mails_enviados WHERE user_id = ${ID} AND estado <> 'enviado'`) as { tipo: string; motivo: string | null }[]
  return filas.map((f) => `${f.tipo}: ${f.motivo}`).join(' | ') || 'sin filas con error'
}

/** El cron del día: `ahora` simula la fecha (sólo fuera de producción). */
async function correrCron(page: Page, ahora: Date) {
  const res = await page.request.get(`${CONFIG.cronRuta}?${CONFIG.parametroDeFecha}=${encodeURIComponent(ahora.toISOString())}`, {
    headers: { authorization: `Bearer ${variable('CRON_SECRET')}` },
  })
  expect(res.status(), 'el cron responde 200 con el CRON_SECRET de staging').toBe(200)
  return res
}

/** «Hace N días» para el docente: se atrasa su alta en lugar de esperar. */
async function atrasarAlta(dias: number) {
  await sql`UPDATE users SET created_at = NOW() - make_interval(days => ${dias}) WHERE id = ${ID}`
}

/** Renderiza la plantilla pura y la captura (1280 y 390 px). */
async function capturarMail(page: Page, tipo: DatosDeMail['tipo']) {
  const comunes = { nombre: 'Docente', urlDelBoton: 'https://ejemplo.test/teacher' }
  const datos: DatosDeMail =
    tipo === 'bienvenida_3'
      ? { tipo, ...comunes, mensajeParaAlumnos: 'Hola, les dejo la tarea de fracciones. Entren por este link.' }
      : tipo === 'practico'
        ? { tipo, ...comunes, alumno: 'Alumno Prueba', tema: 'fracciones', aciertos: 3, total: 5, leCuesta: 'sumar fracciones' }
        : tipo === 'semanal'
          ? { tipo, ...comunes, hayActividad: false }
          : { tipo, ...comunes }
  const mail = armarMail(datos, { urlDeBaja: 'https://ejemplo.test/avisos-mail/baja?t=ejemplo' })
  mkdirSync(DIR, { recursive: true })
  await page.setContent(mail.html)
  expect(await page.locator('img').count(), `${tipo}: no lleva imágenes`).toBe(0)
  for (const ancho of [1280, 390]) {
    await page.setViewportSize({ width: ancho, height: 900 })
    await page.screenshot({ path: `${DIR}/${tipo}-${ancho}.png`, fullPage: true })
  }
}

async function alumnoPractica(browser: Browser, codigo: string, nombre: string) {
  const contexto = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const pa = await contexto.newPage()
  await pa.goto(`/aula/${codigo}`)
  await pa.getByRole('textbox', { name: /Cómo te llamás|Nombre/ }).first().fill(nombre)
  await pa.getByRole('button', { name: /Entrar/ }).first().click()
  await pa.waitForURL(/\/aulas/, { timeout: 30_000 })
  await pa.getByRole('button', { name: 'Empezar tarea' }).first().click()
  for (let i = 1; i <= 5; i++) {
    await expect(pa.getByText(new RegExp(`^${i}/5$`))).toBeVisible({ timeout: 60_000 })
    await responderUna(pa)
  }
  await expect(pa.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 60_000 })
  await contexto.close()
}

test.beforeAll(async () => {
  sql = await sqlDeStaging()
  // Válvula: sin la migración 054 no hay registro, y el spec no tiene nada que probar.
  const [{ existe }] = (await sql`SELECT to_regclass('public.mails_enviados') IS NOT NULL AS existe`) as { existe: boolean }[]
  valvulaAbierta = existe && variable('MAESTRIA_MAILS_ACTIVOS') === '1' && Boolean(variable('CRON_SECRET'))
  if (!valvulaAbierta) return
  // El docente del seed usa el email de prueba; si otro usuario ya lo tiene (otro spec), no se pisa.
  const otro = (await sql`SELECT id FROM users WHERE lower(email) = ${EMAIL} AND id <> ${ID}`) as unknown[]
  existiaElEmail = otro.length > 0
  if (!existiaElEmail) await sql`UPDATE users SET email = ${EMAIL}, email_verified = NOW() WHERE id = ${ID}`
  await sql`DELETE FROM mails_enviados WHERE user_id = ${ID}`
})

test.beforeEach(() => {
  test.skip(!valvulaAbierta, 'Sin migración 054 o con MAESTRIA_MAILS_ACTIVOS≠1 la puerta no manda nada (la válvula)')
  test.skip(existiaElEmail, `Otro usuario ya usa ${EMAIL}: el spec no lo pisa`)
})

test.afterAll(async () => {
  if (!valvulaAbierta || existiaElEmail) return
  // Sólo lo del docente de prueba de este spec.
  await sql`DELETE FROM mails_enviados WHERE user_id = ${ID}`
  await sql`UPDATE users SET email = ${`ai6-${ID}@staging.invalid`} WHERE id = ${ID}`
})

let codigoDelGrupo = ''

test('1 · al elegir rol docente llega la bienvenida 1, una sola vez', async ({ page }) => {
  await page.goto('/sign-in')
  await page.evaluate(() => localStorage.setItem('maestria-rol-elegido', 'docente'))
  await entrarConId(page, ID)
  await page.goto('/teacher')
  const soyDocente = page.getByRole('button', { name: /Soy docente/ })
  if (await soyDocente.isVisible().catch(() => false)) await soyDocente.click()
  await page.waitForURL(/\/teacher/, { timeout: 60_000 })
  // Sin venir de /profes, el panel pregunta primero cómo da clases (la modalidad).
  const particulares = page.getByRole('radio', { name: /Doy clases particulares/ })
  // (`isVisible` no espera: se espera con `waitFor`.)
  if (await particulares.waitFor({ state: 'visible', timeout: 20_000 }).then(() => true).catch(() => false)) await particulares.click()
  await expect.poll(async () => (await enviados(CONFIG.tipos.bienvenida1)).length, { timeout: 30_000 }).toBe(1)
  // Recargar y volver a entrar no repite el mail (idempotente).
  await page.reload()
  await page.waitForTimeout(2_000)
  expect(await enviados(CONFIG.tipos.bienvenida1)).toHaveLength(1)
  await capturarMail(page, CONFIG.tipos.bienvenida1)
})

test('2 · «día 2» sin materia → mail del día 2; el cron dos veces no lo repite', async ({ page }) => {
  await atrasarAlta(2)
  await correrCron(page, new Date())
  expect(await enviados(CONFIG.tipos.bienvenida2)).toHaveLength(1)
  await correrCron(page, new Date())
  expect(await enviados(CONFIG.tipos.bienvenida2), 'segunda corrida del cron').toHaveLength(1)
  // Todavía no corresponde el del día 5.
  expect(await enviados(CONFIG.tipos.bienvenida3)).toHaveLength(0)
  await capturarMail(page, CONFIG.tipos.bienvenida2)
})

test('3 · con materia y sin práctica, «día 5» → mandar la tarea a 2 alumnos', async ({ page }) => {
  await entrarConId(page, ID)
  const materia = await page.request.post('/api/teacher/programs', {
    data: {
      subjectName: 'Matemática',
      units: [{ id: 'u1', name: 'Unidad 1: Números', topics: [{ id: 't1', name: 'Fracciones' }, { id: 't2', name: 'Decimales' }] }],
      pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '3er Año', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con ejemplos y práctica guiada.' },
      nivel: 'Secundario',
      grado: '3er Año',
      createdFrom: 'manual',
    },
  })
  expect(materia.ok(), await materia.text()).toBe(true)

  // Un cuestionario de 5 aprobado y mandado (mismo camino que AA4, IA simulada).
  await simularGeneracion(page)
  await page.goto('/teacher')
  await page.locator('[data-arranque="lista"]').getByRole('button', { name: 'Armar el cuestionario' }).click()
  await page.waitForURL(/seccion=tareas/)
  await page.getByRole('button', { name: /Unidad 1:/ }).first().click()
  await page.getByRole('button', { name: /^Generar cuestionario/ }).click()
  await page.getByRole('spinbutton', { name: 'Cantidad de preguntas' }).fill('5')
  await page.getByRole('button', { name: /^(Ejercicios|Examen práctico|Práctico:)/ }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByText('Guardadas (1)')).toBeVisible({ timeout: 120_000 })
  await page.getByRole('button', { name: 'Revisá y aprobá' }).first().click()
  await page.getByRole('button', { name: /Aprobar todas y mandar/ }).click()
  await page.getByRole('button', { name: /^(Aprobar las \d+ y mandar|Aprobar y mandar igual)$/ }).click()
  await page.getByRole('dialog', { name: 'Mandar la tarea' }).getByRole('button', { name: 'Mandar la tarea' }).click()
  await expect(page.getByText('La tarea ya está en el grupo.')).toBeVisible({ timeout: 60_000 })
  const link = await page.getByRole('dialog').getByRole('textbox').first().inputValue()
  codigoDelGrupo = link.match(/\/aula\/([A-Z0-9]+)/)?.[1] ?? ''
  expect(codigoDelGrupo).toMatch(/^[A-Z0-9]{4,}$/)
  await page.keyboard.press('Escape')

  await atrasarAlta(5)
  // El mismo docente recibe el 2 (día 2, sin materia) y después el 3 (día 5, con materia y sin práctica).
  await correrCron(page, new Date())
  expect(await enviados(CONFIG.tipos.bienvenida3)).toHaveLength(1)
  await capturarMail(page, CONFIG.tipos.bienvenida3)
})

test('4 · el alumno practica → «Tu alumno practicó» (uno por día)', async ({ page, browser }) => {
  // La regla es sólo para docentes con plan `gratis`: si el seed quedó en otro estado, falla acá y lo dice.
  await entrarConId(page, ID)
  const plan = (await (await page.request.get('/api/teacher/plan')).json()) as { plan?: { estado?: string } }
  expect(plan.plan?.estado, 'el docente del seed tiene que estar en plan gratis').toBe('gratis')
  await alumnoPractica(browser, codigoDelGrupo, 'Alumno Prueba AI6')
  await expect.poll(async () => (await enviados(CONFIG.tipos.practico)).length, { timeout: 30_000 }).toBe(1)
  console.log('con error:', await conError())
  // Un segundo alumno el mismo día se junta para el siguiente: sigue habiendo uno.
  await alumnoPractica(browser, codigoDelGrupo, 'Alumna Prueba AI6')
  await page.waitForTimeout(3_000)
  expect(await enviados(CONFIG.tipos.practico), 'máximo uno por día').toHaveLength(1)
  await capturarMail(page, CONFIG.tipos.practico)
})

test('5 · la baja desde el link (con clic de confirmación, sin sesión) apaga sólo ese tipo', async ({ browser }) => {
  // Se firma con el AUTH_SECRET de staging (el mismo del servidor), como el link del mail.
  const t = firmarBaja({ userId: ID, tipo: 'practico' }, new Date(), variable('AUTH_SECRET'))
  const anonimo = await browser.newContext({ viewport: { width: 390, height: 844 } }) // sin sesión
  const pagina = await anonimo.newPage()
  await pagina.goto(`${CONFIG.baja.rutaPublica}?t=${encodeURIComponent(t)}`)
  // Abrir el link NO aplica la baja: pregunta y espera la confirmación.
  await expect(pagina.getByText(MAILS_DOCENTE.baja.pregunta('practico'))).toBeVisible({ timeout: 30_000 })
  await pagina.screenshot({ path: `${DIR}/baja-pregunta-390.png`, fullPage: true })
  const prefsAntes = (await sql`SELECT practico FROM mails_preferencias WHERE user_id = ${ID}`) as { practico: boolean }[]
  expect(prefsAntes[0]?.practico ?? true, 'sólo abrir el link no da de baja').toBe(true)
  await pagina.getByRole('button', { name: MAILS_DOCENTE.baja.darmeDeBaja }).click()
  await expect(pagina.getByText(MAILS_DOCENTE.baja.listoDe('practico'))).toBeVisible({ timeout: 30_000 })
  await pagina.screenshot({ path: `${DIR}/baja-listo-390.png`, fullPage: true })
  // Un link inválido no rompe: dice que venció y ofrece entrar a la cuenta.
  await pagina.goto(`${CONFIG.baja.rutaPublica}?t=basura`)
  await expect(pagina.getByText(MAILS_DOCENTE.baja.linkVencido)).toBeVisible()
  await expect(pagina.getByRole('link', { name: MAILS_DOCENTE.baja.entrar }).or(pagina.getByRole('button', { name: MAILS_DOCENTE.baja.entrar }))).toBeVisible()
  await anonimo.close()

  // La baja quedó guardada sólo para ese tipo: las otras preferencias y la baja total no se tocan.
  // (No se prueba con un tercer alumno: el plan gratis tiene 2 lugares y el 3.º ve el muro.)
  const [prefs] = (await sql`SELECT bienvenida, semanal, practico, baja_total_el FROM mails_preferencias WHERE user_id = ${ID}`) as {
    bienvenida: boolean
    semanal: boolean
    practico: boolean
    baja_total_el: string | null
  }[]
  expect(prefs, 'la baja creó la fila de preferencias').toBeDefined()
  expect(prefs.practico).toBe(false)
  expect(prefs.bienvenida).toBe(true)
  expect(prefs.semanal).toBe(true)
  expect(prefs.baja_total_el).toBeNull()
})

// Para que TS no marque sin uso lo que el borrador deja listo.
void preguntasSimuladas
