import { expect, test, type ConsoleMessage } from '@playwright/test'
import { aparece, borrarAlumnaNueva, contenido, entrarConId, marca, responderUna, simularGeneracion, sqlDeStaging, esDeVercel } from './ayudas'
import { esperarHidratacion } from './az-ayudas'
import { carpetaDeCapturas } from './capturas'
import { ALUMNOS_LANDING, AUTODIDACTA as T, ONBOARDING_ALUMNO, PREPARAR } from '../lib/textos'

/**
 * L61 (M2) · Quien se prepara solo, desde el anuncio de /alumnos hasta ver su plan, a 390 y 1280, con la generación simulada en el
 * navegador (USD 0):
 *
 *   /alumnos con las UTM del anuncio → «Empezar gratis» → /sign-in de alumno con vuelta a /preparar → ingreso de desarrollo →
 *   directo al formulario (ux67) → materia con los temas escritos a mano y la fecha → diagnóstico → plan.
 *
 * En todo el camino: ni un aviso de error en pantalla, ni un error en la consola, ni un pedido a Meta (sin píxel, C16).
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l61-autodidacta-desde-alumnos.spec.ts
 *
 * El ingreso de desarrollo solo entra a usuarios que ya existen: la cuenta (`stg-l61aut-…@staging.invalid`, sin rol) se crea en
 * la base y se borra al final con todo lo suyo.
 */
const SELLO = Date.now().toString(36)
const TEMAS = 'Unidad 1\n- El concepto de cultura\n- Etnocentrismo y relativismo\nUnidad 2\n- Familia y parentesco\n- Ritos de paso'
const ANUNCIO = '/alumnos?utm_source=instagram&utm_medium=paid&utm_campaign=alumnos-2027-01&utm_content=prueba'
const PEDIDO_A_META = /\/\/([^/]*\.)?(facebook\.(com|net)|fbcdn\.net)\/|fbevents/

for (const ancho of [390, 1280] as const) {
  test.describe(`a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: 844 } })

    const DIR = carpetaDeCapturas(`l61-autodidacta/${ancho}`)
    const CUENTA = `stg-l61aut-${SELLO}-${ancho}`
    const MATERIA = `E2E · L61 Antropología ${marca()}`

    test.afterAll(async () => borrarAlumnaNueva(CUENTA))

    test('L61 · de /alumnos al plan, sin errores y sin píxel', async ({ page, context }) => {
      test.setTimeout(300_000)
      const sql = await sqlDeStaging()

      const errores: string[] = []
      const aMeta: string[] = []
      context.on('request', (pedido) => {
        if (PEDIDO_A_META.test(pedido.url())) aMeta.push(pedido.url())
      })
      page.on('pageerror', (e) => errores.push(`[excepción] ${page.url()} ${e.message}`))
      page.on('console', (m: ConsoleMessage) => {
        if (m.type() === 'error' && !esDeVercel(m)) errores.push(`[consola] ${page.url()} ${m.text()} ${m.location().url}`)
      })
      async function sinErrores(paso: string) {
        const avisos = await page.locator('main [role="alert"]:visible, [role="dialog"] [role="alert"]:visible').allInnerTexts()
        expect(avisos.filter((t) => t.trim()), `avisos en pantalla · ${paso}`).toEqual([])
        expect(errores, `errores de consola · ${paso}`).toEqual([])
        expect(aMeta, `pedidos a Meta · ${paso}`).toEqual([])
        await page.screenshot({ path: `${DIR}/${paso}.png` })
      }

      await simularGeneracion(page, { diagnostico: { userId: CUENTA } }) // CS2: el diagnóstico trae el cobro firmado, como la generación real

      // ── 1 · Llega del anuncio ───────────────────────────────────────────────
      await page.goto(ANUNCIO)
      await expect(page.getByRole('heading', { level: 1, name: ALUMNOS_LANDING.titulo })).toBeVisible()
      await expect(page.getByText(ALUMNOS_LANDING.gratis(1, 2), { exact: true })).toBeVisible()
      await sinErrores('01-anuncio')

      // ── 2 · «Empezar gratis» → ingreso de alumno con vuelta a /preparar ─────
      await contenido(page).locator('[data-empezar-alumnos]').click()
      await page.waitForURL(/\/sign-in\?/)
      expect(Object.fromEntries(new URL(page.url()).searchParams)).toEqual({
        rol: 'alumno',
        callbackUrl: '/preparar',
        utm_source: 'instagram',
        utm_medium: 'paid',
        utm_campaign: 'alumnos-2027-01',
        utm_content: 'prueba',
      })
      await esperarHidratacion(page) // la marca «viene de preparar» la deja esta pantalla
      await sinErrores('02-ingreso')

      // ── 3 · La cuenta nueva entra por el ingreso de desarrollo (en lugar de Google) ──
      await sql`
        INSERT INTO users (id, email, name, created_at, updated_at)
        VALUES (${CUENTA}, ${`${CUENTA}@staging.invalid`}, 'Alumna Prueba L61', NOW(), NOW())
      `
      await page.evaluate(() => localStorage.setItem('maestria-rol-elegido', 'alumno')) // lo que deja el botón de Google
      await entrarConId(page, CUENTA)
      await page.goto('/preparar') // a donde vuelve Google (el callbackUrl)

      // ── 4 · Directo al formulario: ni la bienvenida de preparar (ux67) ni la de grupos ──
      await page.waitForURL(/\/autodidacta/, { timeout: 60_000 })
      // Primero el formulario: recién ahí se sabe que no hubo pantalla en el medio.
      await expect(page.getByRole('button', { name: T.escribirTemas.boton })).toBeVisible({ timeout: 60_000 })
      await expect(page.getByRole('heading', { name: PREPARAR.bienvenida.titulo })).toHaveCount(0)
      await expect(page.getByText(ONBOARDING_ALUMNO.queEs.titulo, { exact: true })).toHaveCount(0)
      await sinErrores('03-sin-bienvenida')

      // ── 5 · La materia, con los temas escritos a mano, y la fecha ───────────
      await esperarHidratacion(page)
      await page.getByRole('button', { name: T.escribirTemas.boton }).click()
      await page.getByLabel(T.escribirTemas.etiqueta, { exact: true }).fill(TEMAS)
      await page.getByRole('button', { name: T.escribirTemas.usar }).click()
      await expect(page.getByText(T.escribirTemas.anotamos(2, 4), { exact: true })).toBeVisible()
      await page.getByLabel(T.nombre, { exact: true }).fill(MATERIA)
      const examen = new Date(Date.now() + 20 * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })
      await page.getByLabel(T.fechaExamen, { exact: true }).fill(examen)
      await page.getByRole('button', { name: T.crear, exact: true }).click()
      await expect(page.getByRole('heading', { name: MATERIA })).toBeVisible({ timeout: 60_000 })
      await esperarHidratacion(page)
      // El cupo de la materia: 1 diagnóstico y 2 prácticas.
      const cupo = contenido(page).locator('[data-pase="gratis"]')
      await expect(cupo).toContainText(T.gratis(2, true))
      await sinErrores('04-materia')

      // ── 6 · El diagnóstico (IA simulada) ────────────────────────────────────
      await page.getByRole('button', { name: T.hacerDiagnostico }).first().click()
      const verMiPlan = page.getByRole('link', { name: T.verMiPlan })
      for (let i = 0; i < 30 && !(await aparece(verMiPlan, 2_000)); i++) await responderUna(page)
      await expect(verMiPlan).toBeVisible()
      await sinErrores('05-diagnostico')

      // ── 7 · El plan ─────────────────────────────────────────────────────────
      await verMiPlan.click()
      await expect(page.getByRole('heading', { name: T.plan })).toBeVisible({ timeout: 60_000 })
      await expect(cupo).toContainText(T.gratis(2, false)) // el diagnóstico ya se usó
      await sinErrores('06-plan')

      const materias = (await sql`SELECT subject_name FROM teacher_programs WHERE user_id = ${CUENTA}`) as { subject_name: string }[]
      expect(materias).toEqual([{ subject_name: MATERIA }])
    })
  })
}
