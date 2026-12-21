import { expect, test } from '@playwright/test'
import { entrarConId, IA_REAL, marca, sqlDeStaging } from './ayudas'
import { guardarMedidas, hastaLaPrimeraPregunta, responderSinDevolucion, segundos, vigilar } from './bp-ayudas'
import { AUTODIDACTA, PREPARAR, TRABAJO_PRACTICO } from '../lib/textos'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

/**
 * BP2 · Agus (20), de punta a punta y con IA REAL: la lectura del programa (PDF ficticio), el diagnóstico, un trabajo
 * práctico, la semana del final con fecha movida en la base y «¿Cómo te fue?». Cuesta unos USD 0,50 (BK5 midió 0,51).
 * Solo corre con `BP_IA_REAL=1`.
 *
 *   BP_IA_REAL=1 npx playwright test e2e/bp-agus.spec.ts --workers=1 --reporter=line
 *
 * El pase se deja vigente en la base (el canje y el pago ya los cubre BI6, con simulación). Datos: una alumna
 * `stg-bp-agus-<sufijo>` y su materia «E2E · BP …», que se borran al final. Medidas: `docs/capturas/bp/agus/medidas.json`.
 */
const VIEWPORT = { width: 390, height: 844 }
const SUFIJO = Date.now().toString(36)
const AGUS_ID = `stg-bp-agus-${SUFIJO}`
const CODIGO = 'INSTITUTO-BP'
const PDF = 'qa-fixtures/programas-terciario/didactica-de-la-matematica.pdf'

test.use({ viewport: VIEWPORT, locale: 'es-AR', video: 'on' })
test.skip(!IA_REAL, 'Con IA real: correr con BP_IA_REAL=1')

test('BP · Agus (20): del link con código a «¿Cómo te fue?», con la IA real', async ({ browser }) => {
  test.setTimeout(900_000)
  const sql = await sqlDeStaging()
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${AGUS_ID}, ${`${AGUS_ID}@staging.invalid`}, 'Agus Prueba BP', 'ALUMNO', true, NOW(), NOW())
  `
  const contexto = await browser.newContext({ baseURL: BASE, viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', recordVideo: { dir: carpetaDeCapturas('bp/agus/video') } })
  const page = await contexto.newPage()
  const { consola, cincoXX } = vigilar(page)
  const medidas: Record<string, unknown> = { persona: 'Agus (20)', ancho: VIEWPORT.width, iaReal: true }
  const foto = (nombre: string) => page.screenshot({ path: carpetaDeCapturas(`bp/agus/${nombre}-390.png`) })
  const t0 = Date.now()

  try {
    // 1 · El link con código, sin sesión.
    await page.goto(`/preparar?codigo=${CODIGO}`)
    await expect(page.getByRole('heading', { level: 1, name: PREPARAR.titulo })).toBeVisible()
    await expect(page.getByText(PREPARAR.conCodigo(CODIGO))).toBeVisible()
    await foto('01-preparar-con-codigo')

    // 2 · Entra con cuenta: va directo al programa, sin casilla de 18 (BO2).
    await entrarConId(page, AGUS_ID)
    await page.goto(`/preparar?codigo=${CODIGO}`)
    await page.waitForURL(/\/autodidacta\?codigo=INSTITUTO-BP/, { timeout: 60_000 })
    await expect(page.getByRole('heading', { name: AUTODIDACTA.titulo, level: 1 })).toBeVisible({ timeout: 60_000 })
    await expect(page.getByRole('checkbox')).toHaveCount(0)

    // 3 · Sube el programa: la lectura es real.
    let t = Date.now()
    await page.locator('input[type="file"]').setInputFiles(PDF)
    await expect(page.getByText(/^Leímos \d+ unidades? y \d+ temas?\./)).toBeVisible({ timeout: 240_000 })
    medidas.segundosDeLaLecturaDelPrograma = segundos(t)
    const nombre = `E2E · BP Didáctica ${marca()}`
    await page.getByLabel(AUTODIDACTA.nombre).fill(nombre)
    await page.getByLabel(AUTODIDACTA.fechaExamen).fill(new Date(Date.now() + 25 * 86_400_000).toISOString().slice(0, 10))
    await foto('02-programa-leido')
    await page.getByRole('button', { name: AUTODIDACTA.crear }).click()
    await expect(page.getByRole('heading', { name: nombre, level: 1 })).toBeVisible({ timeout: 60_000 })
    const materia = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
    expect(materia).toBeGreaterThan(0)
    // El pase, como lo dejaría el canje o el webhook (ya probados en BI6 y en BQ).
    await sql`UPDATE teacher_programs SET pase_hasta = CURRENT_DATE + 40 WHERE id = ${materia} AND user_id = ${AGUS_ID} AND personal = TRUE`
    await page.reload()
    await expect(page.getByText(/Tenés el pase de esta materia hasta el/)).toBeVisible({ timeout: 60_000 })

    // 4 · Diagnóstico.
    t = Date.now()
    await page.getByRole('button', { name: AUTODIDACTA.hacerDiagnostico }).click()
    await page.getByRole('button', { name: 'Empezar', exact: true }).click({ timeout: 90_000 }) // la app avisa «puede tardar hasta medio minuto»: el plazo por defecto (20 s) es menor
    medidas.segundosHastaLaPrimeraPreguntaDelDiagnostico = await hastaLaPrimeraPregunta(page, t)
    medidas.preguntasDelDiagnostico = await responderSinDevolucion(page, 30)
    await page.getByRole('link', { name: AUTODIDACTA.verMiPlan }).click()
    await expect(page.getByRole('heading', { name: 'Tu plan hasta el examen' })).toBeVisible({ timeout: 60_000 })
    await foto('03-plan')

    // 5 · Trabajo práctico de la Unidad 1 (comentario de un texto o fuente).
    const bloque = page.locator('[data-practicar-a-medida]')
    await bloque.scrollIntoViewIfNeeded()
    await bloque.getByRole('checkbox', { name: /^Unidad 1\b/ }).check()
    await bloque.getByRole('button', { name: AUTODIDACTA.practicar.trabajoPractico, exact: true }).click()
    await bloque.getByRole('button', { name: new RegExp(`^${TRABAJO_PRACTICO.tipos.comentario.nombre}`) }).click()
    t = Date.now()
    await bloque.getByRole('button', { name: AUTODIDACTA.practicar.empezarTP }).click()
    await expect(page.getByRole('heading', { name: TRABAJO_PRACTICO.titulo, level: 2 })).toBeVisible({ timeout: 180_000 })
    medidas.segundosHastaLasConsignas = segundos(t)
    const consignas = page.getByRole('textbox', { name: /^Consigna \d+ de \d+/ })
    const cuantas = await consignas.count()
    expect(cuantas).toBeGreaterThan(0)
    for (let i = 0; i < cuantas; i++) await consignas.nth(i).fill('El número se usa para contar, ordenar y medir; en el aula se construye con situaciones y material concreto antes de pasar a la escritura.')
    t = Date.now()
    await page.getByRole('button', { name: TRABAJO_PRACTICO.entregar }).click()
    await expect(page.getByRole('heading', { name: TRABAJO_PRACTICO.devolucionTitulo })).toBeVisible({ timeout: 180_000 })
    medidas.segundosHastaLaDevolucionDelTP = segundos(t)
    await foto('04-devolucion-del-tp')
    await page.getByRole('button', { name: TRABAJO_PRACTICO.volver }).click()

    // 6 · La semana del final: el examen pasa a estar a 4 días.
    await sql`UPDATE teacher_programs SET fecha_examen = CURRENT_DATE + 4 WHERE id = ${materia} AND user_id = ${AGUS_ID} AND personal = TRUE`
    await page.goto(`/autodidacta/${materia}`)
    const semana = page.locator('[data-semana-del-final]')
    await expect(semana).toBeVisible({ timeout: 60_000 })
    await expect(semana.getByText(/^Te faltan [345] días: hoy, simulacro de 20 minutos$/)).toBeVisible()
    await foto('05-semana-del-final')
    t = Date.now()
    await semana.getByRole('button', { name: AUTODIDACTA.semanaDelFinal.hacerElSimulacro(20) }).click()
    await page.locator('button:not([disabled])').filter({ hasText: /^Empezar$/ }).click({ timeout: 60_000 })
    medidas.segundosHastaLaPrimeraPreguntaDelSimulacro = await hastaLaPrimeraPregunta(page, t)
    medidas.preguntasDelSimulacro = await responderSinDevolucion(page, 30)
    await page.getByRole('link', { name: AUTODIDACTA.volverAMiPlan }).click()
    await expect(page.locator('[data-semana-del-final]')).toBeVisible({ timeout: 60_000 })

    // 7 · El día después: «¿Cómo te fue?» → «Aprobé» archiva la materia.
    await sql`UPDATE teacher_programs SET fecha_examen = CURRENT_DATE - 1 WHERE id = ${materia} AND user_id = ${AGUS_ID} AND personal = TRUE`
    await page.goto(`/autodidacta/${materia}`)
    const comoTeFue = page.locator('[data-como-te-fue]')
    await expect(comoTeFue.getByRole('heading', { name: AUTODIDACTA.comoTeFue.titulo })).toBeVisible({ timeout: 60_000 })
    await foto('06-como-te-fue')
    await comoTeFue.getByRole('button', { name: AUTODIDACTA.comoTeFue.aprobe, exact: true }).click()
    await page.waitForURL(/\/autodidacta\?aprobada=1/, { timeout: 60_000 })
    await expect(page.getByText(AUTODIDACTA.comoTeFue.felicitacion)).toBeVisible({ timeout: 60_000 })

    medidas.segundosTotales = segundos(t0)
    medidas.erroresDeConsola = consola
    medidas.respuestas5xx = cincoXX
    guardarMedidas('agus', medidas)
    expect(cincoXX, 'respuestas 5xx').toEqual([])
  } finally {
    await contexto.close().catch(() => {})
    await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${AGUS_ID}`.catch(() => {})
    await sql`DELETE FROM autodidacta_usos WHERE user_id = ${AGUS_ID}`.catch(() => {})
    await sql`DELETE FROM teacher_programs WHERE user_id = ${AGUS_ID}`.catch(() => {})
    await sql`DELETE FROM users WHERE id = ${AGUS_ID}`.catch(() => {})
  }
})
