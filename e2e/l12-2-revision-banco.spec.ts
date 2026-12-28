import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { carpetaDeCapturas } from './capturas'
import { limpiarEqa, MODELO, PREGUNTAS, sembrarPrograma, TEMA_CENTRO, type Sql } from './l11-datos'
import { claveDeTema } from '../lib/programas-compartidos-banco'
import { BANCO_DEL_PROGRAMA as T, ETIQUETAS_ACCESIBLES } from '../lib/textos'

/**
 * L12.2 · La revisión del admin en /admin/programas/[clave]: filtros, «Ver completa» y retirar varias con motivo. Sin IA (USD 0).
 *
 * Exige el server de staging con MAESTRIA_BANCO_DEL_PROGRAMA=1 y ADMIN_EMAILS con stg-admin-qa@staging.invalid, y la 080.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l12-2-revision-banco.spec.ts --workers=1
 *
 * Datos `eqa-` (e2e/l11-datos.ts) con prefijos propios, sembrados acá y borrados al final y al principio.
 */
const ADMIN_ID = 'stg-admin-qa'
const PREFIJOS = { guion: 'eqa-l122-', slug: 'eqal122' }
const SUFIJO = Date.now().toString(36)
const CENTRO = claveDeTema(TEMA_CENTRO)

let sql: Sql
let programa: Awaited<ReturnType<typeof sembrarPrograma>>

test.beforeAll(async () => {
  sql = await sqlDeStaging()
  await limpiarEqa(sql, PREFIJOS)
  programa = await sembrarPrograma(sql, PREFIJOS, SUFIJO)
})

test.afterAll(async () => {
  if (sql) await limpiarEqa(sql, PREFIJOS)
})

test.beforeEach(async () => {
  await sql`UPDATE banco_programa_preguntas SET estado = 'activa', retirada_motivo = NULL WHERE programa_id = ${programa.programaId} AND modelo = ${MODELO}`
})

async function sinGravesNiDesborde(page: Page, incluir: string, donde: string) {
  await page.locator(incluir).evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined))))
  const { violations } = await new AxeBuilder({ page }).include(incluir).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.impact} · ${v.id}`), `${donde}: axe`).toEqual([])
  const { ancho, visible } = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect(ancho, `${donde}: scrollWidth ${ancho} > clientWidth ${visible}`).toBeLessThanOrEqual(visible)
}

for (const [ancho, alto] of [[1280, 900], [390, 844]]) {
  test(`L12.2 · a ${ancho} px: filtrar, ver completa y retirar 2 con motivo`, async ({ page }) => {
    test.setTimeout(180_000)
    await page.setViewportSize({ width: ancho, height: alto })
    await sinPrimeraVez(page.context())
    await entrarConId(page, ADMIN_ID)
    await page.goto(`/admin/programas/${programa.slug}`)
    const seccion = contenido(page).locator('[data-banco-del-programa]')
    await expect(seccion, 'necesita MAESTRIA_BANCO_DEL_PROGRAMA=1 y ADMIN_EMAILS').toBeVisible({ timeout: 90_000 })
    const cuenta = seccion.locator('[data-cuenta-del-filtro]')
    const captura = (nombre: string) => page.screenshot({ path: carpetaDeCapturas(`l11/l12-${nombre}-${ancho}.png`), fullPage: true })

    // Filtro por tipo y por tema, con la cuenta.
    const filtroTipo = seccion.getByLabel(T.filtros.tipo, { exact: true })
    const filtroTema = seccion.getByLabel(T.filtros.tema, { exact: true })
    await filtroTipo.selectOption('true_false')
    await expect(cuenta).toHaveText(T.filtros.resultado(4, 0))
    await filtroTema.selectOption(CENTRO)
    await expect(cuenta).toHaveText(T.filtros.resultado(2, 0))
    await expect(seccion.locator('[data-tema]')).toHaveCount(1)
    await filtroTipo.selectOption('')
    await expect(cuenta).toHaveText(T.filtros.resultado(6, 0))

    const tema = seccion.locator(`[data-tema="${CENTRO}"]`)
    await tema.getByText(T.preguntas.resumen(6), { exact: true }).click()
    await expect(tema.locator('[data-pregunta]')).toHaveCount(6)

    // «Ver completa» muestra la clave.
    const filas = (await sql`
      SELECT id, pregunta FROM banco_programa_preguntas
      WHERE programa_id = ${programa.programaId} AND tema_clave = ${CENTRO} AND tipo = 'multiple_choice' ORDER BY id
    `) as { id: number; pregunta: { question: string; options: string[]; correctAnswer: number } }[]
    const [una, otra] = filas
    expect(PREGUNTAS.map((p) => p.pregunta.question)).toContain(una.pregunta.question)
    const fila = tema.locator(`[data-pregunta="${una.id}"]`)
    await fila.getByRole('button', { name: /^Ver completa la pregunta / }).click()
    const completa = fila.locator('[data-pregunta-completa]')
    await expect(completa).toBeVisible()
    const correcta = completa.getByRole('listitem').filter({ hasText: ETIQUETAS_ACCESIBLES.correccion.correcta })
    await expect(correcta).toHaveCount(1)
    await expect(correcta).toContainText(una.pregunta.options[una.pregunta.correctAnswer])
    await sinGravesNiDesborde(page, '[data-banco-del-programa]', `${ancho} · completa`)

    // Elegir 2 y «Retirar 2» con motivo.
    const elegidas = [una.id, otra.id]
    for (const id of elegidas) await tema.locator(`[data-pregunta="${id}"]`).getByRole('checkbox').check()
    const barra = seccion.locator('[data-barra-de-seleccion]')
    await expect(barra).toContainText(T.varias.elegidas(2))
    await sinGravesNiDesborde(page, '[data-banco-del-programa]', `${ancho} · elegidas`)
    await captura('elegidas')
    await barra.getByRole('button', { name: T.varias.retirar(2), exact: true }).click()
    const dialogo = page.getByRole('alertdialog')
    await expect(dialogo).toBeVisible()
    await dialogo.getByRole('radio', { name: T.varias.motivos.repetida }).check()
    await sinGravesNiDesborde(page, '[role="alertdialog"]', `${ancho} · diálogo`)
    await captura('dialogo')
    await dialogo.getByRole('button', { name: T.varias.confirmar, exact: true }).click()

    await expect(dialogo).toBeHidden({ timeout: 60_000 })
    await expect(seccion.getByRole('status').filter({ hasText: T.varias.retiradas(2) })).toBeVisible()
    await expect(seccion.locator('[data-lista-del-banco]')).toBeFocused()
    await expect(barra).toHaveCount(0)
    await expect(cuenta).toHaveText(T.filtros.resultado(4, 2), { timeout: 60_000 })

    const retiradas = (await sql`
      SELECT id, retirada_motivo FROM banco_programa_preguntas
      WHERE programa_id = ${programa.programaId} AND estado = 'retirada' ORDER BY id
    `) as { id: number; retirada_motivo: string }[]
    expect(retiradas).toEqual(elegidas.map((id) => ({ id, retirada_motivo: `Retirada por el admin: ${T.varias.motivos.repetida}` })))
    await sinGravesNiDesborde(page, '[data-banco-del-programa]', `${ancho} · retiradas`)
    await captura('retiradas')
  })
}
