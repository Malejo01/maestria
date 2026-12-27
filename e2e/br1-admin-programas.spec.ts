import { mkdirSync, readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { DOCENTE, entrarComo, entrarConId, sqlDeStaging, capturaCompleta } from './ayudas'
import { PROGRAMAS_ADMIN as T } from '../lib/textos'
import { carpetaDeCapturas } from './capturas'

/**
 * Tanda BR · BR1 (BR5 de la tanda) — /admin/programas de punta a punta, con la lectura SIMULADA (USD 0):
 *
 *   1. Mauro-admin sube 3 programas ficticios de qa-fixtures/programas-terciario/ de una vez. La lectura con IA se
 *      simula: el spec deja en la base 3 borradores armados desde los .md ficticios y `page.route` responde el
 *      POST de cada archivo con el id de su borrador. Lo que se prueba es la pantalla, no el modelo.
 *   2. Corrige una unidad mal leída, reordena, suma un tema, guarda y publica.
 *   3. Escribe un código: el link lleva `&codigo=…`. Copiar link y Copiar mensaje para WhatsApp.
 *   4. Un docente que no es admin recibe 404 en las pantallas y en la API.
 *
 * Necesita:
 *   - la migración 071 en staging (si falta, el spec se salta: la válvula);
 *   - BR1_ADMIN_ID = id de un usuario de staging cuyo email esté en ADMIN_EMAILS del dev server (si no, se salta
 *     la parte de admin; la de 404 corre igual).
 *
 *   BR1_ADMIN_ID=<id> npx playwright test e2e/br1-admin-programas.spec.ts --project=escritorio --workers=1
 *
 * Todo lo que crea se borra al final (los borradores llevan creado_por = stg-br1-<sufijo>).
 */
const SUFIJO = Date.now().toString(36)
const CREADOR = `stg-br1-${SUFIJO}`
const ADMIN_ID = process.env.BR1_ADMIN_ID ?? ''
const DIR = carpetaDeCapturas('br1')
const FIXTURES = 'qa-fixtures/programas-terciario'
const ARCHIVOS = ['didactica-de-la-matematica', 'psicologia-educacional', 'alfabetizacion-inicial']
/** De cada programa ficticio hay un PDF, salvo psicología, que solo existe en Word (de paso se prueban los dos tipos). */
const EXTENSION: Record<string, string> = { 'psicologia-educacional': 'docx' }
const archivoDe = (a: string) => `${a}.${EXTENSION[a] ?? 'pdf'}`

test.describe.configure({ mode: 'serial' })

interface Unidad {
  id: string
  name: string
  topics: { id: string; name: string }[]
}

/** Las unidades y temas de un .md ficticio: «### Unidad N: …» y sus viñetas (hasta 5 por unidad). */
function temarioDe(archivo: string): { titulo: string; unidades: Unidad[] } {
  const lineas = readFileSync(`${FIXTURES}/${archivo}.md`, 'utf8').split(/\r?\n/)
  const titulo = (lineas.find((l) => l.startsWith('# ')) ?? '# Programa').slice(2).trim()
  const unidades: Unidad[] = []
  for (const linea of lineas) {
    const unidad = /^###\s+(Unidad.*)$/.exec(linea)
    if (unidad) {
      const id = `u-${unidades.length + 1}`
      unidades.push({ id, name: unidad[1].trim(), topics: [] })
    } else if (unidades.length && /^- /.test(linea)) {
      const u = unidades[unidades.length - 1]
      if (u.topics.length < 5) u.topics.push({ id: `${u.id}-t-${u.topics.length + 1}`, name: linea.slice(2).trim() })
    }
  }
  const validas = unidades.filter((u) => u.topics.length > 0).map((u, i) => ({ ...u, id: `u-${i + 1}`, topics: u.topics.map((t, j) => ({ id: `u-${i + 1}-t-${j + 1}`, name: t.name })) }))
  return { titulo, unidades: validas }
}

async function borrarLoCreado() {
  const sql = await sqlDeStaging()
  await sql`DELETE FROM programas_compartidos WHERE creado_por = ${CREADOR}`
}

async function hay071(page: Page): Promise<boolean> {
  const res = await page.request.get('/api/admin/programas')
  return res.status() !== 409
}

test.afterAll(async () => {
  await borrarLoCreado().catch(() => {})
})

test('1 · subir 3 programas, corregir, publicar, copiar el link y el mensaje (lectura simulada)', async ({ page, context }) => {
  test.skip(!ADMIN_ID, 'BR1_ADMIN_ID sin definir: hace falta el id de un usuario de staging cuyo email esté en ADMIN_EMAILS del dev server.')
  test.setTimeout(240_000)
  mkdirSync(DIR, { recursive: true })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await entrarConId(page, ADMIN_ID)
  test.skip(!(await hay071(page)), 'Falta la migración 071 en staging (válvula): el spec corre cuando la 071 está.')

  // La lectura simulada: tres borradores ya armados, y el POST de cada archivo responde con el suyo.
  const sql = await sqlDeStaging()
  const ids: number[] = []
  for (const archivo of ARCHIVOS) {
    const { titulo, unidades } = temarioDe(archivo)
    const [fila] = (await sql`
      INSERT INTO programas_compartidos (nombre, carrera, nivel, temario, archivo_nombre, estado, creado_por)
      VALUES (${`E2E BR1 ${titulo}`}, '', 'Superior', ${JSON.stringify(unidades)}::jsonb, ${archivoDe(archivo)}, 'borrador', ${CREADOR})
      RETURNING id
    `) as { id: number }[]
    ids.push(Number(fila.id))
  }
  let pedidos = 0
  await page.route('**/api/admin/programas', async (ruta) => {
    if (ruta.request().method() !== 'POST') return ruta.continue()
    const indice = pedidos++
    await ruta.fulfill({ json: { resultados: [{ archivo: archivoDe(ARCHIVOS[indice]), ok: true, id: ids[indice] }] } })
  })

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/admin/programas')
  await expect(page.getByRole('heading', { name: T.titulo, level: 1 })).toBeVisible({ timeout: 60_000 })
  await capturaCompleta(page, `${DIR}/01-programas-vacio-1280.png`)

  // Los tres a la vez, con el selector de archivos.
  await page.getByLabel(T.subir.etiqueta, { exact: true }).setInputFiles(ARCHIVOS.map((a) => `${FIXTURES}/${archivoDe(a)}`))
  await page.getByRole('button', { name: T.subir.boton }).click()
  await expect(page.getByRole('status').filter({ hasText: T.subir.resumen(3, 0) })).toBeVisible({ timeout: 60_000 })
  expect(pedidos).toBe(3)
  for (const id of ids) await expect(page.locator(`[data-programa="${id}"]`)).toContainText(T.estados.borrador, { timeout: 30_000 })
  await capturaCompleta(page, `${DIR}/02-tres-borradores-1280.png`)

  // Abre el primero y corrige una unidad «mal leída».
  await page.locator(`[data-programa="${ids[0]}"] a`).click()
  await expect(page.getByRole('heading', { name: T.editor.temario })).toBeVisible()
  await page.getByLabel(/^Carrera o profesorado/).fill('Profesorado ficticio')
  await page.getByLabel(T.editor.nombreDeUnidad(1), { exact: true }).fill('Unidad 1 corregida')
  // Reordena: la unidad 2 sube y queda primera; la corregida queda segunda.
  await page.getByRole('button', { name: T.editor.subirUnidad(2) }).click()
  await expect(page.getByLabel(T.editor.nombreDeUnidad(2), { exact: true })).toHaveValue('Unidad 1 corregida')
  // Suma un tema a la primera unidad y borra el último de la segunda.
  await page.getByRole('button', { name: T.editor.sumarTema(1) }).click()
  await page.getByLabel(T.editor.nombreDeTema(1, 6), { exact: true }).fill('Tema sumado a mano')
  await page.getByRole('button', { name: T.editor.borrarTema(2, 5) }).click()
  await capturaCompleta(page, `${DIR}/03-editor-1280.png`)
  await page.getByRole('button', { name: T.editor.guardar }).click()
  await expect(page.getByRole('status').filter({ hasText: T.editor.guardado })).toBeVisible({ timeout: 30_000 })

  // Publica: aparece el link con el slug.
  await page.getByRole('button', { name: T.estado.publicar, exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: T.estado.publicado })).toBeVisible({ timeout: 30_000 })
  const [publicado] = (await sql`SELECT slug, estado, temario, carrera FROM programas_compartidos WHERE id = ${ids[0]}`) as { slug: string; estado: string; temario: Unidad[]; carrera: string }[]
  expect(publicado.estado).toBe('publicado')
  expect(publicado.slug).toMatch(/^[a-z][a-z0-9]{6}$/)
  expect(publicado.carrera).toBe('Profesorado ficticio')
  expect(publicado.temario[1].name).toBe('Unidad 1 corregida')
  expect(publicado.temario[0].topics.at(-1)?.name).toBe('Tema sumado a mano')
  expect(publicado.temario[1].topics).toHaveLength(4)

  // El link, con y sin código.
  const link = page.locator('[data-link-del-programa]')
  await expect(link).toHaveText(new RegExp(`/preparar\\?programa=${publicado.slug}$`))
  await page.getByLabel(T.compartir.codigo, { exact: true }).fill('fundadora-br1')
  await expect(link).toHaveText(new RegExp(`/preparar\\?programa=${publicado.slug}&codigo=FUNDADORA-BR1$`))
  const esperado = (await link.innerText()).trim()

  await page.getByRole('button', { name: T.compartir.copiarLink }).click()
  await expect(page.getByRole('status').filter({ hasText: T.compartir.copiado })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(esperado)

  await page.getByRole('button', { name: T.compartir.copiarMensaje }).click()
  const mensaje = await page.evaluate(() => navigator.clipboard.readText())
  expect(mensaje).toContain(esperado)
  expect(mensaje).toContain(`E2E BR1 ${temarioDe(ARCHIVOS[0]).titulo}`)
  await capturaCompleta(page, `${DIR}/04-publicado-link-1280.png`)

  // Un código que no es válido no se suma al link.
  await page.getByLabel(T.compartir.codigo, { exact: true }).fill('a b!')
  await expect(link).toHaveText(new RegExp(`programa=${publicado.slug}$`))
  await page.getByLabel(T.compartir.codigo, { exact: true }).fill('fundadora-br1')

  // La URL del link es la de esta misma página (en staging no manda a producción).
  expect.soft(esperado.startsWith(new URL(page.url()).origin), 'BR1c: el link usa el origen de la página (si falla, :3000 todavía no tiene BR1c): ' + esperado).toBe(true)

  // Lo mismo a 390.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(250)
  await capturaCompleta(page, `${DIR}/05-publicado-link-390.png`)
  await page.goto('/admin/programas')
  await expect(page.getByRole('heading', { name: T.lista.titulo })).toBeVisible()
  await capturaCompleta(page, `${DIR}/06-lista-390.png`)

  // Se abre por el slug, y se archiva: el link deja de estar activo.
  await page.goto(`/admin/programas/${publicado.slug}`)
  await page.getByRole('button', { name: T.estado.archivar }).click()
  // BR9 · Archivar pide confirmación.
  await page.getByRole('alertdialog').getByRole('button', { name: T.estado.archivarConfirmar }).click()
  await expect(page.getByRole('status').filter({ hasText: T.estado.archivado })).toBeVisible({ timeout: 30_000 })
  const [archivado] = (await sql`SELECT estado, slug FROM programas_compartidos WHERE id = ${ids[0]}`) as { estado: string; slug: string }[]
  expect(archivado).toEqual({ estado: 'archivado', slug: publicado.slug })
})

test('2 · un docente que no es admin recibe 404 en las pantallas y en la API', async ({ page }) => {
  await entrarComo(page, DOCENTE)
  for (const ruta of ['/admin/programas', '/admin/programas/abcdefg', '/admin/programas/1']) {
    const respuesta = await page.goto(ruta)
    expect(respuesta?.status(), ruta).toBe(404)
  }
  expect((await page.request.get('/api/admin/programas')).status()).toBe(404)
  expect((await page.request.get('/api/admin/programas/1')).status()).toBe(404)
  expect((await page.request.patch('/api/admin/programas/1', { data: { estado: 'publicado' } })).status()).toBe(404)
  expect((await page.request.post('/api/admin/programas', { multipart: { file: { name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') } } })).status()).toBe(404)
})
