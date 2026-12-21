import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { hashDelCodigo, identificador } from '../lib/ingreso-email'
import { INGRESO } from '../lib/textos'
import { sqlDeStaging } from './ayudas'
import { esperarHidratacion } from './az-ayudas'

/**
 * AH1 · Ingreso con email y código de 6 dígitos, contra STAGING.
 *
 * Resend acepta `delivered@resend.dev` sin entregar nada. El código viaja por
 * mail y en la base queda sólo su hash, así que el spec, una vez hecho el
 * pedido, reemplaza en staging la fila `codigo:<email>` por el hash de un
 * código conocido (`sqlDeStaging` se niega si la base no está marcada staging).
 * Necesita AUTH_RESEND_KEY y AUTH_EMAIL_FROM en el servidor; sin ellas la
 * opción de email no existe (la válvula) y el spec se saltea.
 *
 * Limpieza: borra el usuario de prueba y sus tokens sólo si lo creó el spec.
 */
const EMAIL = 'delivered@resend.dev'
const CODIGO = '424242'
const T = INGRESO.email

function secretoDeStaging(): string {
  const valor = readFileSync('.env.staging.local', 'utf8').match(/^AUTH_SECRET=(.*)$/m)?.[1]?.replace(/^["']|["']$/g, '')
  if (!valor) throw new Error('Falta AUTH_SECRET en .env.staging.local')
  return valor
}

async function limpiarTokens() {
  const sql = await sqlDeStaging()
  await sql`DELETE FROM verification_tokens WHERE identifier IN (${identificador('codigo', EMAIL)}, ${identificador('pedido', EMAIL)}, ${identificador('intento', EMAIL)})`
}

/** Deja en staging un código conocido para EMAIL, vigente 10 minutos. */
async function fijarCodigo(codigo: string) {
  const sql = await sqlDeStaging()
  const hash = hashDelCodigo(EMAIL, codigo, secretoDeStaging())
  const filas = (await sql`
    UPDATE verification_tokens SET token = ${hash}, expires = NOW() + INTERVAL '10 minutes'
    WHERE identifier = ${identificador('codigo', EMAIL)} RETURNING 1
  `) as unknown[]
  expect(filas.length, 'el pedido de código tendría que haber dejado la fila codigo:<email>').toBe(1)
}

async function abrirEmail(page: Page) {
  await page.goto('/sign-in?rol=docente')
  await esperarHidratacion(page)
  await expect(page.getByRole('button', { name: INGRESO.conGoogle })).toBeVisible()
  const abrir = page.getByRole('button', { name: T.abrir })
  test.skip(!(await abrir.isVisible()), 'Sin AUTH_RESEND_KEY / AUTH_EMAIL_FROM la opción de email no aparece (la válvula)')
  await abrir.click()
}

async function pedirCodigo(page: Page, email = EMAIL) {
  await page.getByLabel(T.etiquetaEmail, { exact: true }).fill(email)
  const [res] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/ingreso/codigo') && r.request().method() === 'POST'),
    page.getByRole('button', { name: T.pedirCodigo }).click(),
  ])
  return res
}

test.describe.configure({ mode: 'serial' })

let existiaAntes = false

test.beforeAll(async () => {
  const sql = await sqlDeStaging()
  existiaAntes = ((await sql`SELECT 1 FROM users WHERE lower(email) = ${EMAIL}`) as unknown[]).length > 0
  await limpiarTokens()
})

test.afterAll(async () => {
  const sql = await sqlDeStaging()
  await limpiarTokens()
  if (!existiaAntes) {
    // Sólo lo que creó este spec: el usuario de prueba y lo que cuelga de él.
    const ids = ((await sql`SELECT id FROM users WHERE lower(email) = ${EMAIL}`) as { id: string }[]).map((u) => u.id)
    for (const id of ids) {
      await sql`DELETE FROM accounts WHERE user_id = ${id}`
      await sql`DELETE FROM users WHERE id = ${id}`
    }
  }
})

test('la opción de email está debajo de «Seguir con Google» y Google sigue primero', async ({ page }) => {
  await page.goto('/sign-in?rol=docente')
  const google = page.getByRole('button', { name: INGRESO.conGoogle })
  const email = page.getByRole('button', { name: T.abrir })
  await esperarHidratacion(page)
  await expect(google).toBeVisible()
  test.skip(!(await email.isVisible()), 'Sin clave de Resend la opción de email no aparece (la válvula)')
  const [a, b] = [await google.boundingBox(), await email.boundingBox()]
  expect(a!.y).toBeLessThan(b!.y)
})

test('código equivocado → dice qué hacer, y no entra', async ({ page }) => {
  await abrirEmail(page)
  const res = await pedirCodigo(page)
  expect(res.status()).toBe(200)
  await fijarCodigo(CODIGO)
  await page.getByLabel(T.etiquetaCodigo, { exact: true }).fill('999999')
  await page.getByRole('button', { name: T.entrar, exact: true }).click()
  await expect(page.getByText(T.incorrecto)).toBeVisible()
  await expect(page).toHaveURL(/\/sign-in/)
})

test('código con menos de 6 números → lo avisa sin llamar al servidor', async ({ page }) => {
  await abrirEmail(page)
  await pedirCodigo(page)
  await page.getByLabel(T.etiquetaCodigo, { exact: true }).fill('12345')
  await page.getByRole('button', { name: T.entrar, exact: true }).click()
  await expect(page.getByText(T.codigoInvalido)).toBeVisible()
})

test('email mal escrito → error antes de pedir nada', async ({ page }) => {
  await abrirEmail(page)
  await page.getByLabel(T.etiquetaEmail, { exact: true }).fill('esto-no-es-un-email')
  await page.getByRole('button', { name: T.pedirCodigo }).click()
  await expect(page.getByText(T.emailInvalido)).toBeVisible()
})

test('docente nuevo: pide el código, lo escribe y entra', async ({ page }) => {
  await limpiarTokens()
  await abrirEmail(page)
  const res = await pedirCodigo(page)
  expect(res.status()).toBe(200)
  await expect(page.getByText(T.enviadoA(EMAIL))).toBeVisible()
  await fijarCodigo(CODIGO)
  await page.getByLabel(T.etiquetaCodigo, { exact: true }).fill(CODIGO)
  await page.getByRole('button', { name: T.entrar, exact: true }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/sign-in'), { timeout: 60_000 })

  const sesion = (await (await page.request.get('/api/auth/session')).json()) as { user?: { email?: string; id?: string } }
  expect(sesion.user?.email).toBe(EMAIL)

  const sql = await sqlDeStaging()
  const usuarios = (await sql`SELECT id FROM users WHERE lower(email) = ${EMAIL}`) as { id: string }[]
  expect(usuarios, 'una sola cuenta para ese email').toHaveLength(1)
  expect(usuarios[0].id).toBe(sesion.user?.id)
  // El código se usó: la fila ya no existe, no sirve una segunda vez.
  const quedan = (await sql`SELECT 1 FROM verification_tokens WHERE identifier = ${identificador('codigo', EMAIL)}`) as unknown[]
  expect(quedan).toHaveLength(0)
})

test('entrar de nuevo con el mismo email es la misma cuenta, no una nueva', async ({ page }) => {
  await abrirEmail(page)
  await pedirCodigo(page)
  await fijarCodigo(CODIGO)
  await page.getByLabel(T.etiquetaCodigo, { exact: true }).fill(CODIGO)
  await page.getByRole('button', { name: T.entrar, exact: true }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/sign-in'), { timeout: 60_000 })
  const sql = await sqlDeStaging()
  const usuarios = (await sql`SELECT id FROM users WHERE lower(email) = ${EMAIL}`) as unknown[]
  expect(usuarios).toHaveLength(1)
})

test('el 6.º pedido en la hora → mensaje de límite', async ({ page }) => {
  await limpiarTokens()
  await abrirEmail(page)
  for (let i = 1; i <= 5; i++) {
    const res = await page.request.post('/api/ingreso/codigo', { data: { email: EMAIL } })
    expect(res.status(), `pedido ${i}`).toBe(200)
  }
  // El 6.º, por la pantalla: es lo que ve la persona.
  const res = await pedirCodigo(page)
  expect(res.status()).toBe(429)
  await expect(page.getByText(T.limite)).toBeVisible()
})
