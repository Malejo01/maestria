/**
 * EQF7 · Lo que frenaba a un alumno nuevo (recorrido de ux-ui del 30/12), en la app de verdad: quien probó sin cuenta no cae en el
 * ingreso de docentes; el resultado nombra el tema que costó; el detalle dice por qué no está la correcta; y quien vuelve desde
 * otro navegador sabe qué hacer.
 *
 * Datos «E2E AZ», creados y borrados acá. Sin IA (rutas cortadas).
 *   E2E_BASE=http://localhost:3410 npx playwright test e2e/eqf7-el-alumno-que-llega.spec.ts
 */
import { mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext } from '@playwright/test'
import { contenido, sqlDeStaging } from './ayudas'
import { BASE, crearGrupoConTarea, HAY_STAGING, hacerLaTarea, invitadoEnElGrupo, limpiar, MOTIVO_SIN_STAGING, TEMAS, type Grupo } from './az-ayudas'
import { GRUPO, INVITADO, MI_PROGRESO, NOMBRE_REPETIDO, PRACTICA_SIN_CUENTA } from '../lib/textos'

test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.use({ baseURL: BASE, trace: 'off', viewport: { width: 390, height: 844 } })

// El segundo caso vuelve con el nombre del primero.
test.describe.configure({ mode: 'serial' })

const CAPTURAS = process.env.CAPTURAS
if (CAPTURAS) mkdirSync(CAPTURAS, { recursive: true })
const SUFIJO = `${Date.now().toString(36)}eqf7`
const NOMBRE = `Ana ${SUFIJO}`
let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let grupo: Grupo
const ids: string[] = []
const contextos: BrowserContext[] = []

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000)
  sql = await sqlDeStaging()
  grupo = await crearGrupoConTarea(browser, sql, SUFIJO)
  contextos.push(grupo.docente)
})
test.afterAll(async () => {
  await limpiar(sql, grupo?.docenteId ?? `stg-az-docente-${SUFIJO}`, ids, contextos)
})

test('el invitado hace la tarea: el resultado nombra lo que costó y el detalle dice por qué falta la correcta', async ({ browser }) => {
  test.setTimeout(300_000)
  const { contexto, id } = await invitadoEnElGrupo(browser, grupo.codigo, NOMBRE)
  ids.push(id)
  contextos.push(contexto)
  await contexto.route(/\/api\/(generate-quiz|explain-error|quiz\/grade-short-answer|quiz\/revancha|quiz\/pista)/, (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{}' }))
  const page = await contexto.newPage()
  await hacerLaTarea(page, grupo.materia)
  await expect(page.getByText(`Lo que más te costó: ${TEMAS.flojo}.`)).toBeVisible()
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/resultado-390.png` })
  await page.goto('/aulas')
  await expect(page.getByText(INVITADO.aviso)).toBeVisible({ timeout: 60_000 })
  await contenido(page).getByRole('link', { name: /Ver cómo me fue/ }).or(contenido(page).getByRole('button', { name: /Ver cómo me fue/ })).first().click()
  await expect(page.getByText(MI_PROGRESO.correctaMasTarde)).toBeVisible({ timeout: 30_000 })
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/detalle-390.png` })
})

test('desde otro navegador, con el mismo nombre: sabe qué hacer y copia el mensaje', async ({ browser }) => {
  test.setTimeout(120_000)
  const otro = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] })
  contextos.push(otro)
  const page = await otro.newPage()
  await page.goto(`/aula/${grupo.codigo}`)
  await page.getByRole('textbox').first().fill(NOMBRE)
  await page.getByRole('button', { name: /^Entrar al (grupo|curso)$/ }).click()
  await page.getByRole('button', { name: NOMBRE_REPETIDO.alumno.soyYo }).click()
  await expect(page.getByText(NOMBRE_REPETIDO.alumno.pediElLink)).toBeVisible()
  await page.getByRole('button', { name: NOMBRE_REPETIDO.alumno.copiarPedido }).click()
  await expect(page.getByText(NOMBRE_REPETIDO.alumno.copiado)).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(NOMBRE)
  await expect(page.getByText(GRUPO.noPudimosSumarte)).toHaveCount(0)
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/soy-yo-390.png` })
})

test('quien prueba sin cuenta elige para qué la quiere: quien estudia no cae en el ingreso de docentes', async ({ page }) => {
  test.setTimeout(120_000)
  const T = PRACTICA_SIN_CUENTA.muestra
  await page.goto('/probar')
  await contenido(page).getByRole('link', { name: /Secundario/ }).first().click()
  const estudiar = page.getByRole('link', { name: T.paraEstudiar })
  await expect(async () => {
    if (await estudiar.isVisible()) return
    const comprobar = page.getByRole('button', { name: T.comprobar })
    if (await comprobar.isVisible()) {
      const opcion = page.getByRole('radio').first()
      if (await opcion.isVisible()) await opcion.click()
      else await page.getByRole('textbox').first().fill('1')
      await comprobar.click()
    }
    await page.getByRole('button', { name: new RegExp(`^(${T.siguiente}|${T.verResultado})$`) }).click({ timeout: 2_000 })
    await expect(estudiar).toBeVisible({ timeout: 300 })
  }).toPass({ timeout: 60_000 })
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/probar-390.png` })
  await estudiar.click()
  await expect(page).toHaveURL(/rol=alumno&callbackUrl=%2Fautodidacta/)
  await expect(page.getByText(/docente/i)).toHaveCount(0)
})
