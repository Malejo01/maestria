import { mkdirSync, readFileSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { abrirAjustes, contenido, entrarConId, marca, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { AUTODIDACTA } from '../lib/textos'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

/**
 * CG1 · «Agendar en mi calendario» (docs/tandas/tanda-cg-2026-12-20.md). Sin IA: nada se genera.
 * Una alumna con una materia a 20 días, a 390: el botón baja un `.ics` con 2 VEVENT, la fecha del examen, la URL de su materia
 * y ni el nombre de la alumna ni ningún tema. Datos «stg-cg1-…» / @staging.invalid, borrados al final.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cg1-calendario.spec.ts --workers=1
 */
const VIEWPORT = { width: 390, height: 844 }
const DIR = carpetaDeCapturas('cg1-e2e')
const SUFIJO = Date.now().toString(36)
const ALUMNA_ID = `stg-cg1-alumna-${SUFIJO}`
const NOMBRE_ALUMNA = `Valentina Cg${SUFIJO}`
const MATERIA = `E2E CG1 · Biología ${marca()}`
const UNIDADES = [
  { name: 'Unidad 1: La célula', topics: [{ name: 'Estructura de la célula' }, { name: 'Organelas' }] },
  { name: 'Unidad 2: Genética', topics: [{ name: 'ADN y genes' }, { name: 'Mutaciones' }] },
]

test.use({ viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let contexto: BrowserContext
let page: Page
let materiaId = 0

/** «aaaa-mm-dd» de hoy + `dias` en el calendario de Argentina. */
function argentina(dias: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + dias * 86_400_000))
}

test.beforeAll(async ({ browser }) => {
  mkdirSync(DIR, { recursive: true })
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ALUMNA_ID}, ${`${ALUMNA_ID}@staging.invalid`}, ${NOMBRE_ALUMNA}, 'ALUMNO', true, NOW(), NOW())
  `
  contexto = await browser.newContext({ baseURL: BASE, viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', acceptDownloads: true })
  await sinPrimeraVez(contexto)
  page = await contexto.newPage()
  await entrarConId(page, ALUMNA_ID)
  const creada = await page.request.post('/api/autodidacta/materias', { data: { nombre: MATERIA, fechaExamen: argentina(20), unidades: UNIDADES, area: 'ciencias_naturales' } })
  expect(creada.ok(), await creada.text()).toBe(true)
  materiaId = ((await creada.json()) as { id: number }).id
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await contexto?.close().catch(() => {})
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${ALUMNA_ID}`.catch(() => {})
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ${ALUMNA_ID}`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNA_ID}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ${ALUMNA_ID}`.catch(() => {})
})

test('CG1 · «Agendar en mi calendario» baja un .ics con el examen y la práctica, sin temas ni nombre', async () => {
  test.setTimeout(120_000)
  await page.goto(`/autodidacta/${materiaId}`)
  await expect(page.getByRole('heading', { name: MATERIA, level: 1 })).toBeVisible({ timeout: 60_000 })

  // L18-a: el calendario está en «Ajustes y calendario», y sin cambio de fecha no se pide volver a agendar.
  await abrirAjustes(page)
  const boton = page.getByRole('link', { name: AUTODIDACTA.calendario.boton })
  await expect(boton).toBeVisible()
  await expect(contenido(page).getByText(/volvé a agendarlo/)).toHaveCount(0)
  expect((await boton.boundingBox())!.height, 'mide al menos 44 px').toBeGreaterThanOrEqual(44)
  await page.screenshot({ path: `${DIR}/01-agendar-390.png`, fullPage: true })

  const [descarga] = await Promise.all([page.waitForEvent('download'), boton.click()])
  expect(descarga.suggestedFilename()).toBe(AUTODIDACTA.calendario.archivo(materiaId))
  const ruta = await descarga.path()
  const ics = readFileSync(ruta, 'utf-8')

  expect(ics.split('BEGIN:VEVENT').length - 1, 'dos VEVENT: el examen y la práctica').toBe(2)
  expect(ics).toContain(`DTSTART;VALUE=DATE:${argentina(20).replace(/-/g, '')}`)
  expect(ics).toContain('RRULE:FREQ=DAILY;UNTIL=')
  expect(ics).toContain('T220000Z')
  expect(ics).toMatch(new RegExp(`URL:https?://[^\\r\\n]+/autodidacta/${materiaId}\\r?\\n`))
  expect(ics, 'sin VTIMEZONE').not.toContain('VTIMEZONE')

  const desplegado = ics.replace(/\r\n /g, '')
  expect(desplegado).toContain(`Practicar ${MATERIA.replace(/,/g, '\\,')}`)
  for (const ajeno of ['Estructura de la célula', 'Organelas', 'ADN y genes', 'Mutaciones', NOMBRE_ALUMNA, 'Valentina']) {
    expect(desplegado, `el archivo no menciona «${ajeno}»`).not.toContain(ajeno)
  }
})

test('CG1 · la ruta rechaza a quien no es la dueña', async ({ browser }) => {
  // Sin sesión: no llega (el proxy lo manda a ingresar o responde 401); nunca entrega el archivo.
  const anonimo = await browser.newContext({ baseURL: BASE })
  const sinSesion = await anonimo.request.get(`/api/autodidacta/${materiaId}/calendario`, { maxRedirects: 0 })
  expect(sinSesion.headers()['content-type'] ?? '').not.toContain('text/calendar')
  await anonimo.close()
  // La dueña, con una materia que no es suya: 404.
  const ajena = await page.request.get(`/api/autodidacta/${materiaId + 9_000_000}/calendario`)
  expect(ajena.status()).toBe(404)
})

/** CK2 · Baja el archivo del botón y lo devuelve ya desplegado (sin plegado de líneas). */
async function bajarIcs(p: Page): Promise<string> {
  const [descarga] = await Promise.all([p.waitForEvent('download'), p.getByRole('link', { name: AUTODIDACTA.calendario.boton }).click()])
  return readFileSync(await descarga.path(), 'utf-8').replace(/\r\n /g, '')
}
const valores = (ics: string, clave: string) => ics.split('\r\n').filter((l) => l.startsWith(`${clave}:`) || l.startsWith(`${clave};`))
const sinGuiones = (ymd: string) => ymd.replace(/-/g, '')
const diaAntes = (ymd: string) => new Date(Date.parse(`${ymd}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)

test('CK2 · cambiar la fecha pide agendar de nuevo, y el archivo nuevo trae SEQUENCE mayor y las fechas nuevas', async () => {
  test.setTimeout(120_000)
  await page.goto(`/autodidacta/${materiaId}`)
  await expect(page.getByRole('heading', { name: MATERIA, level: 1 })).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText(AUTODIDACTA.calendario.agendarDeNuevo)).toHaveCount(0)

  await abrirAjustes(page)
  const antes = await bajarIcs(page)
  // Se vuelve a plegar: el aviso tiene que verse sin abrir los ajustes (C398).
  const ajustes = contenido(page).locator('[data-ajustes-de-la-materia]')
  await ajustes.locator('summary').first().click()
  await expect(ajustes).not.toHaveAttribute('open')
  const uidAntes = valores(antes, 'UID')
  const secAntes = valores(antes, 'SEQUENCE').map((l) => Number(l.split(':')[1]))
  expect(secAntes).toHaveLength(2)

  await page.getByRole('button', { name: 'Cambiar la fecha' }).click()
  await page.getByLabel('Fecha nueva del examen', { exact: true }).fill(argentina(10))
  await page.getByRole('button', { name: 'Guardar' }).click()
  const aviso = contenido(page).locator('[data-aviso-de-agendar][role="status"]')
  await expect(aviso.getByText(AUTODIDACTA.calendario.agendarDeNuevo)).toBeVisible({ timeout: 30_000 })
  await expect(ajustes, 'los ajustes siguen plegados').not.toHaveAttribute('open')
  await page.screenshot({ path: `${DIR}/ck2-01-agendar-de-nuevo-390.png`, fullPage: true })
  // L21-a (C412): con la fecha cambiada, «Agendar» está junto al aviso, a la vista, y ya no en el plegado.
  const agendar = contenido(page).locator('[data-agendar-examen]')
  await expect(agendar, 'un solo «Agendar»').toHaveCount(1)
  await expect(agendar).toBeVisible()
  await expect(ajustes.locator('[data-agendar-examen]'), '«Agendar» queda fuera de «Ajustes y calendario»').toHaveCount(0)
  // Un minuto de diferencia alcanza para un SEQUENCE mayor.
  await page.waitForTimeout(61_000)

  const despues = await bajarIcs(page)
  expect(valores(despues, 'UID')).toEqual(uidAntes)
  const secDespues = valores(despues, 'SEQUENCE').map((l) => Number(l.split(':')[1]))
  expect(secDespues).toHaveLength(2)
  expect(secDespues[0]).toBe(secDespues[1])
  expect(secDespues[0]).toBeGreaterThan(secAntes[0])
  expect(despues).toContain(`DTSTART;VALUE=DATE:${sinGuiones(argentina(10))}`)
  expect(despues).toContain(`UNTIL=${sinGuiones(diaAntes(argentina(10)))}T220000Z`)
})

test('CK2 · por «¿Cómo te fue?» → «Todavía no rendí» → fecha nueva aparece el mismo texto', async () => {
  test.setTimeout(120_000)
  const sql = await sqlPromesa
  const creada = await page.request.post('/api/autodidacta/materias', { data: { nombre: `${MATERIA} B`, fechaExamen: argentina(20), unidades: UNIDADES, area: 'ciencias_naturales' } })
  expect(creada.ok(), await creada.text()).toBe(true)
  const idB = ((await creada.json()) as { id: number }).id
  // El examen fue ayer: «¿Cómo te fue?» a la vista.
  await sql`UPDATE teacher_programs SET fecha_examen = ${argentina(-1)}::date WHERE id = ${idB} AND user_id = ${ALUMNA_ID}`

  await page.goto(`/autodidacta/${idB}#como-te-fue`)
  const bloque = page.locator('#como-te-fue')
  await expect(bloque).toBeVisible({ timeout: 60_000 })
  await expect(contenido(page).locator('[data-agendar-examen]')).toHaveCount(0)
  await bloque.getByRole('button', { name: AUTODIDACTA.comoTeFue.todaviaNoRendi }).click()
  await page.getByLabel('Fecha nueva del examen', { exact: true }).fill(argentina(10))
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByText(AUTODIDACTA.calendario.agendarNueva)).toBeVisible({ timeout: 30_000 })
  await page.screenshot({ path: `${DIR}/ck2-02-como-te-fue-390.png`, fullPage: true })
})
