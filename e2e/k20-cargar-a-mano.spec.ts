import { expect, test } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { PROGRAMAS_ADMIN as T } from '../lib/textos'

/**
 * K20 · «Cargar a mano» un programa compartido (docs/tandas/tanda-k20-cargar-a-mano-borrador.md). Sin IA.
 *
 * El admin ficticio (stg-admin-qa) lo crea desde /admin/programas, le suma una unidad y un tema, guarda, publica y lo ve en la
 * lista. Al final lo archiva; si el recorrido se corta antes, lo archiva la limpieza, por su nombre («eqa-k20 <sello>»).
 *
 * Necesita la 071 en staging y el dev server de staging con stg-admin-qa@staging.invalid en ADMIN_EMAILS.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/k20-cargar-a-mano.spec.ts --workers=1
 */
const ADMIN_ID = 'stg-admin-qa'
const NOMBRE = `eqa-k20 ${Date.now().toString(36)}`
const UNIDAD = 'eqa-k20 unidad agregada'
const TEMA = 'eqa-k20 tema agregado'
const E = T.editor

test.afterAll(async () => {
  const sql = await sqlDeStaging()
  await sql`UPDATE programas_compartidos SET estado = 'archivado' WHERE nombre = ${NOMBRE}`
})

test('carga a mano, suma una unidad y un tema, publica, lo ve en la lista y lo archiva', async ({ page, context }) => {
  await sinPrimeraVez(context)
  // Guardar, publicar y archivar: se espera la respuesta del PATCH antes de mirar el aviso; si falla, se ve el código.
  const conPatch = async (accion: () => Promise<void>) => {
    const [res] = await Promise.all([page.waitForResponse((r) => r.request().method() === 'PATCH' && r.url().includes('/api/admin/programas/')), accion()])
    expect(res.status()).toBe(200)
  }
  await entrarConId(page, ADMIN_ID)

  await page.goto('/admin/programas')
  await page.getByLabel(T.aMano.etiqueta, { exact: true }).fill(NOMBRE)
  await page.getByRole('button', { name: T.aMano.boton, exact: true }).click()
  await page.waitForURL(/\/admin\/programas\/\d+$/)
  const editor = page.url()

  // Nace con una unidad y un tema de relleno.
  await expect(page.getByLabel(E.nombreDeUnidad(1), { exact: true })).toHaveValue(T.aMano.unidadSembrada)
  await expect(page.getByLabel(E.nombreDeTema(1, 1), { exact: true })).toHaveValue(T.aMano.temaSembrado)

  // L62 · Con el relleno no se publica: se le ponen nombres.
  await page.getByLabel(E.nombreDeUnidad(1), { exact: true }).fill('eqa-k20 primera unidad')
  await page.getByLabel(E.nombreDeTema(1, 1), { exact: true }).fill('eqa-k20 primer tema')
  await page.getByRole('button', { name: E.sumarUnidad, exact: true }).click()
  await page.getByLabel(E.nombreDeUnidad(2), { exact: true }).fill(UNIDAD)
  // La unidad nueva ya trae un «Tema nuevo»: también es relleno, y con él no se publica.
  await page.getByLabel(E.nombreDeTema(2, 1), { exact: true }).fill('eqa-k20 segundo tema')
  await page.getByRole('button', { name: E.sumarTema(2), exact: true }).click()
  await page.getByLabel(E.nombreDeTema(2, 2), { exact: true }).fill(TEMA)
  await conPatch(() => page.getByRole('button', { name: E.guardar, exact: true }).click())
  await expect(contenido(page).locator('[data-aviso-de-guardar]')).toHaveText(E.guardado)

  await conPatch(() => page.getByRole('button', { name: T.estado.publicar, exact: true }).click())
  await expect(contenido(page).locator('[data-aviso-de-estado]')).toContainText(T.estado.publicado)

  // Lo guardado quedó: se vuelve a abrir.
  await page.goto(editor)
  await expect(page.getByLabel(E.nombreDeUnidad(2), { exact: true })).toHaveValue(UNIDAD)
  await expect(page.getByLabel(E.nombreDeTema(2, 2), { exact: true })).toHaveValue(TEMA)

  await page.goto('/admin/programas')
  const fila = page.locator('li[data-programa]').filter({ hasText: NOMBRE })
  await expect(fila).toHaveCount(1)
  await expect(fila.locator('[data-estado-del-programa="publicado"]')).toBeVisible()

  await page.goto(editor)
  // Recién cargada la página, un clic antes de hidratar se pierde: se repite hasta que abre el diálogo.
  const dialogo = page.getByRole('alertdialog')
  await expect(async () => {
    await page.getByRole('button', { name: T.estado.archivar, exact: true }).click()
    await expect(dialogo).toBeVisible({ timeout: 1000 })
  }).toPass()
  await conPatch(() => dialogo.getByRole('button', { name: T.estado.archivarConfirmar, exact: true }).click())
  await expect(contenido(page).locator('[data-aviso-de-estado]')).toContainText(T.estado.archivado)
  await page.goto('/admin/programas')
  await expect(fila.locator('[data-estado-del-programa="archivado"]')).toBeVisible()
})
