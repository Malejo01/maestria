import { expect, test } from '@playwright/test'
import { IA_REAL, marca, responderUna, sqlDeStaging } from './ayudas'
import { BASE, crearGrupoConTarea, HAY_STAGING, limpiar, MOTIVO_SIN_STAGING, saltearPrimeraVez, sinViolacionesGraves } from './az-ayudas'
import { guardarMedidas, segundos, vigilar } from './bp-ayudas'
import { INVITADO } from '../lib/textos'

/**
 * BP2 · Valen (13, invitado), en el celular (390 × 844), con la PISTA REAL (BO1: el modelo la piensa y Sonnet la chequea; si regala
 * la respuesta cae a la pista general). Cuesta unos USD 0,05. Solo corre con `BP_IA_REAL=1`.
 *
 *   BP_IA_REAL=1 npx playwright test e2e/bp-valen.spec.ts --workers=1 --reporter=line
 *
 * La tarea es de 20 preguntas fijas, sembradas por la API (`crearGrupoConTarea`): lo real que se mide acá es la pista. Valen entra con
 * el link del grupo y su nombre, sin cuenta; pide una pista en cada una de las 3 primeras preguntas (una por pregunta) y mide cuánto
 * tarda en verse (meta BO1: ≤ 10 s) y si vino la general (`general: true` en la respuesta de `/api/quiz/pista`); contesta las 20 y
 * llega al resultado. Medidas: `docs/capturas/bp/valen/medidas.json`. Todo se borra al final.
 */
const SUFIJO = `${Date.now().toString(36)}bp`
const NOMBRE = `E2E · Valen BP ${marca()}`
const PEDIDAS = 3

test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.skip(!IA_REAL, 'Con IA real: correr con BP_IA_REAL=1')
test.use({ viewport: { width: 390, height: 844 }, baseURL: BASE })

test('BP · Valen (13, invitado): entra con el link, pide una pista real y llega al resultado', async ({ browser }) => {
  test.setTimeout(600_000)
  const sql = await sqlDeStaging()
  const grupo = await crearGrupoConTarea(browser, sql, SUFIJO)
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', recordVideo: { dir: 'docs/capturas/bp/valen/video' } })
  const page = await contexto.newPage()
  const { consola, cincoXX } = vigilar(page)
  const medidas: Record<string, unknown> = { persona: 'Valen (13, invitado)', ancho: 390, iaReal: true }
  const foto = (nombre: string) => page.screenshot({ path: `docs/capturas/bp/valen/${nombre}-390.png` })
  let valenId = ''
  const t0 = Date.now()

  try {
    // 1 · Entra con el link del grupo y su nombre.
    await page.goto(`/aula/${grupo.codigo}`)
    await expect(page.getByRole('button', { name: /Entrar/ }).first()).toBeEnabled({ timeout: 30_000 })
    await page.getByRole('textbox').first().fill(NOMBRE)
    await page.getByRole('button', { name: /Entrar/ }).first().click()
    await page.waitForURL(/\/aulas/)
    await saltearPrimeraVez(page)
    valenId = ((await (await page.request.get('/api/student/viewer')).json()) as { id: string }).id

    // 2 · Su tarea.
    await page.goto('/aulas')
    await saltearPrimeraVez(page)
    await foto('01-aulas')
    await page.getByRole('listitem').filter({ hasText: /Tarea de fracciones/ }).first().getByRole('button', { name: 'Empezar tarea' }).click()
    await expect(page.getByText(/^1\/\d+$/)).toBeVisible({ timeout: 60_000 })
    const total = Number((await page.getByText(/^1\/\d+$/).innerText()).split('/')[1])
    await sinViolacionesGraves(page, 'una pregunta de la tarea')

    // 3 · La pista real en las primeras preguntas: una por pregunta, con el tiempo de cada una.
    const pistas: { pregunta: number; segundos: number; general: boolean | null; estado: number; texto: string }[] = []
    for (let i = 1; i <= total; i++) {
      await expect(page.getByText(new RegExp(`^${i}/${total}$`))).toBeVisible()
      if (i <= PEDIDAS) {
        const pedir = page.getByRole('button', { name: 'Pedir una pista' })
        await expect(pedir).toHaveCount(1)
        const t = Date.now()
        const respuesta = page.waitForResponse((r) => r.url().includes('/api/quiz/pista') && r.request().method() === 'POST', { timeout: 60_000 })
        await pedir.click()
        const r = await respuesta
        const cuerpo = (await r.json().catch(() => ({}))) as { pista?: string; general?: boolean }
        const caja = page.getByRole('status').filter({ hasText: 'Pista:' })
        await expect(caja).toBeVisible({ timeout: 30_000 })
        pistas.push({ pregunta: i, segundos: segundos(t), general: cuerpo.general ?? null, estado: r.status(), texto: (await caja.innerText()).slice(0, 300) })
        // Una por pregunta: el botón ya no está.
        await expect(pedir).toHaveCount(0)
        if (i === 1) await foto('02-pista')
      }
      await responderUna(page)
    }
    medidas.pistas = pistas
    medidas.pistasQueCayeronALaGeneral = pistas.filter((p) => p.general).length
    const tiempos = pistas.map((p) => p.segundos).sort((a, b) => a - b)
    medidas.segundosDeLaPistaMaximo = tiempos.at(-1)
    for (const p of pistas) expect(p.estado, `la pista de la pregunta ${p.pregunta} respondió ${p.estado}`).toBe(200)
    expect(tiempos.at(-1)!, 'el alumno nunca espera más de 10 s por la pista (BO1)').toBeLessThanOrEqual(10)

    // 4 · El resultado, y la invitación a crear su cuenta.
    await expect(page.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 60_000 })
    await foto('03-resultado')
    await page.goto('/aulas')
    await saltearPrimeraVez(page)
    await expect(page.getByRole('region', { name: INVITADO.regionAria })).toContainText(INVITADO.aviso)

    medidas.segundosTotales = segundos(t0)
    medidas.erroresDeConsola = consola
    medidas.respuestas5xx = cincoXX
    guardarMedidas('valen', medidas)
    expect(cincoXX, 'respuestas 5xx').toEqual([])
  } finally {
    await contexto.close().catch(() => {})
    await limpiar(sql, grupo.docenteId, valenId ? [valenId] : [], [grupo.docente])
  }
})
