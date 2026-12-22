import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { PEDIDO_LISTO, PORTAL } from '../lib/textos'
import { aparece, contenido, sqlDeStaging } from './ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { llegarA } from './portal-ayudas'

/**
 * Tanda DB · DB1 (C227) · La materia que pidió la alumna la espera en la portada. IA en 0.
 *
 *   1. Un invitado `stg-db1-…` entra al portal (arma una materia cualquiera para tener cookie) y se siembra un programa PUBLICADO del
 *      instituto con `perfil.pedidoDeAlumno = { fecha, anio, carrera, invitadoHash: md5(id) }` (la marca ya reducida, como la deja DA1).
 *   2. En 390 y en 1280 la portada muestra «Ya está la materia que pediste» con la materia y «Practicar».
 *   3. Otro invitado `stg-db1-…` no ve la línea.
 *   4. «Practicar» abre la materia; al volver, la línea desapareció y la materia quedó en «Seguí con…».
 *   5. Ninguna ruta de IA se llamó y `ai_usage_log` quedó igual.
 *
 *   E2E_BASE=http://localhost:3000 npx playwright test e2e/db1-pedida-en-la-portada.spec.ts --workers=1   (con MAESTRIA_PORTAL_INSTITUCION=1)
 *
 * Datos: el instituto `instituto-demo` (ficticio), dos invitados `stg-db1-<sufijo>-a|b` y un programa `stg-db1-<sufijo>`: todo se borra en el `afterAll`.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const SLUG = 'instituto-demo'
const SUFIJO = Date.now().toString(36)
const NOMBRE_A = `stg-db1-${SUFIJO}-a`
const NOMBRE_B = `stg-db1-${SUFIJO}-b`
const SLUG_PEDIDA = `stgdb1${SUFIJO}`.slice(0, 16) // slugValido: [a-z][a-z0-9]{4,15}, sin guiones
const MATERIA_PEDIDA = `stg-db1 Materia pedida ${SUFIJO}`
const MATERIA_DEMO = 'Didáctica de la Matemática'
const TEMARIO = [{ name: 'Unidad 1', topics: [{ name: 'Tema 1' }, { name: 'Tema 2' }] }]

let sql: Awaited<ReturnType<typeof sqlDeStaging>> | undefined
let contextoA: BrowserContext
let a: Page
let programaId = 0
let filasDeIA = -1
const llamadasDeIA: string[] = []

const cuentaIA = async () => Number(((await sql!`SELECT COUNT(*)::int AS n FROM ai_usage_log`) as { n: number }[])[0].n)

async function entrarComo(browser: Browser, nombre: string): Promise<{ contexto: BrowserContext; page: Page }> {
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await contexto.route(/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|quiz\/grade-short-answer)/, async (ruta) => {
    llamadasDeIA.push(ruta.request().url())
    await ruta.abort('blockedbyclient')
  })
  const page = await contexto.newPage()
  const respuesta = await page.goto(`/i/${SLUG}`)
  expect(respuesta?.status(), 'la portada devolvió 404: falta MAESTRIA_PORTAL_INSTITUCION=1, la migración 074 o el seed del instituto').toBe(200)
  await esperarHidratacion(page)
  await llegarA(page, MATERIA_DEMO)
  await page.getByRole('button', { name: new RegExp(`^${MATERIA_DEMO}`) }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Tu nombre', { exact: true }).fill(nombre)
  await dialogo.getByRole('button', { name: `Entrar a ${MATERIA_DEMO}` }).click()
  await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
  return { contexto, page }
}

const contextosExtra: BrowserContext[] = []

test.beforeAll(async ({ browser }) => {
  sql = await sqlDeStaging().catch(() => undefined)
  if (sql) filasDeIA = await cuentaIA().catch(() => -1)
  const e = await entrarComo(browser, NOMBRE_A)
  contextoA = e.contexto
  a = e.page
})

test.afterAll(async () => {
  try {
    if (sql) {
      for (const nombre of [NOMBRE_A, NOMBRE_B]) {
        const filas = (await sql`SELECT id FROM users WHERE name = ${nombre} AND is_guest = TRUE`) as { id: string }[]
        for (const { id } of filas) {
          await sql`DELETE FROM quiz_attempts WHERE user_id = ${id}`.catch((e) => console.log('[db1] limpieza de intentos:', String(e).slice(0, 120)))
          await sql`DELETE FROM teacher_programs WHERE user_id = ${id} AND personal = TRUE`.catch((e) => console.log('[db1] limpieza de materias:', String(e).slice(0, 120)))
          await sql`DELETE FROM users WHERE id = ${id} AND is_guest = TRUE`.catch((e) => console.log('[db1] limpieza del invitado:', String(e).slice(0, 120)))
        }
      }
      await sql`DELETE FROM programas_compartidos WHERE slug = ${SLUG_PEDIDA}`.catch((e) => console.log('[db1] limpieza del programa:', String(e).slice(0, 120)))
    }
  } finally {
    await contextoA?.close()
    for (const c of contextosExtra) await c.close().catch(() => undefined)
  }
})

test('1 · se siembra el programa publicado con la marca del pedido de A', async () => {
  test.skip(!sql, 'sin la base de staging no se puede sembrar')
  const [u] = (await sql!`SELECT id FROM users WHERE name = ${NOMBRE_A} AND is_guest = TRUE`) as { id: string }[]
  expect(u?.id, 'no se encontró al invitado A').toBeTruthy()
  const [inst] = (await sql!`SELECT id FROM instituciones WHERE slug = ${SLUG}`) as { id: number }[]
  expect(inst?.id, 'no está el instituto de demo').toBeTruthy()
  const perfil = { pedidoDeAlumno: { fecha: new Date().toISOString(), anio: 1, carrera: 'Profesorado de Matemática (ficticio)', invitadoHash: '' } }
  const [fila] = (await sql!`
    INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id, perfil)
    VALUES (${SLUG_PEDIDA}, ${MATERIA_PEDIDA}, 'Profesorado de Matemática (ficticio)', 1, 'Superior', ${JSON.stringify(TEMARIO)}::jsonb, 'publicado', ${`stg-db1-${SUFIJO}`}, NOW(), ${inst.id},
            jsonb_set(${JSON.stringify(perfil)}::jsonb, '{pedidoDeAlumno,invitadoHash}', to_jsonb(md5(${u.id}::text))))
    RETURNING id
  `) as { id: number }[]
  programaId = Number(fila.id)
  expect(programaId).toBeGreaterThan(0)
})

for (const [ancho, alto] of [
  [390, 844],
  [1280, 800],
] as const) {
  test(`2 · a ${ancho}: A ve «${PEDIDO_LISTO.titulo}» con la materia y «Practicar»`, async () => {
    test.skip(!programaId, 'no se sembró el programa')
    await a.setViewportSize({ width: ancho, height: alto })
    await a.goto(`/i/${SLUG}`)
    await esperarHidratacion(a)
    const titulo = contenido(a).getByRole('heading', { name: PEDIDO_LISTO.titulo })
    expect(await aparece(titulo, 15_000), 'no se ve la línea de la materia pedida').toBe(true)
    await expect(contenido(a).getByText(MATERIA_PEDIDA, { exact: true })).toBeVisible()
    await expect(contenido(a).getByRole('button', { name: PEDIDO_LISTO.practicarMateria(MATERIA_PEDIDA) })).toBeVisible()
    const { ancho: scroll, visible } = await a.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
    expect(scroll).toBeLessThanOrEqual(visible)
  })
}

test('3 · otro invitado no ve la línea', async ({ browser }) => {
  test.skip(!programaId, 'no se sembró el programa')
  const b = await entrarComo(browser, NOMBRE_B)
  contextosExtra.push(b.contexto)
  await b.page.goto(`/i/${SLUG}`)
  await esperarHidratacion(b.page)
  await expect(contenido(b.page).getByRole('heading', { level: 1 })).toBeVisible()
  await expect(contenido(b.page).getByText(PEDIDO_LISTO.titulo, { exact: true })).toHaveCount(0)
  await expect(contenido(b.page).getByText(MATERIA_PEDIDA)).toHaveCount(0)
})

test('4 · «Practicar» abre la materia; después la línea desaparece y la materia queda en «Seguí con…»', async () => {
  test.skip(!programaId, 'no se sembró el programa')
  await a.setViewportSize({ width: 390, height: 844 })
  await a.goto(`/i/${SLUG}`)
  await esperarHidratacion(a)
  await contenido(a).getByRole('button', { name: PEDIDO_LISTO.practicarMateria(MATERIA_PEDIDA) }).click()
  await a.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
  const materiaId = Number(a.url().match(/autodidacta\/(\d+)/)?.[1])
  expect(materiaId).toBeGreaterThan(0)

  await a.goto(`/i/${SLUG}`)
  await esperarHidratacion(a)
  await expect(contenido(a).getByRole('heading', { name: PORTAL.portada.seguiCon })).toBeVisible({ timeout: 15_000 })
  await expect(contenido(a).getByRole('heading', { name: PEDIDO_LISTO.titulo })).toHaveCount(0)
  const enlace = contenido(a).getByRole('link', { name: new RegExp(MATERIA_PEDIDA) })
  await expect(enlace).toHaveAttribute('href', `/autodidacta/${materiaId}`)
})

test('5 · ninguna ruta de IA se llamó y ai_usage_log quedó igual', async () => {
  expect(llamadasDeIA).toEqual([])
  test.skip(!sql || filasDeIA < 0, 'sin la base de staging no se puede comparar ai_usage_log')
  expect(await cuentaIA()).toBe(filasDeIA)
})
