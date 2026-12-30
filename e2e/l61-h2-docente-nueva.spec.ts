import { expect, test, type ConsoleMessage } from '@playwright/test'
import { aparece, contenido, elegirYGenerar, entrarConId, guardarYSeguir, marca, sqlDeStaging, esDeVercel } from './ayudas'
import { borrarTodo, simularGeneracionConStream } from './ar1-ayudas'
import { carpetaDeCapturas } from './capturas'

/**
 * L61-1 (H2 de publicidad-enero-2027.md) · La docente nueva que llega del anuncio y manda su primera tarea, a 390 px,
 * con la generación simulada en el navegador (USD 0):
 *
 *   /profes/a2 con las UTM del anuncio → «Empezar gratis» → /sign-in con origen y UTM → ingreso de desarrollo →
 *   «¿Cómo das clases?» → materia del plan oficial → curso → generar → revisar → mandar.
 *
 * En todo el camino: ni un aviso de error en pantalla ni un error en la consola.
 *
 * LÍMITE (como en aw4-hitos): el ingreso de desarrollo solo entra a usuarios que ya existen en staging, así que la
 * cuenta se crea en la base y el hito `registro` (el único que guarda las UTM en `hitos_docente`) no se marca. Lo que
 * sí se comprueba es que la cookie que ese hito lee llega hasta después del ingreso con `utm_content=a2-prueba`.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l61-h2-docente-nueva.spec.ts
 *
 * La docente (`stg-l61h2-…@staging.invalid`) y todo lo que crea se borran al final.
 */
const SELLO = Date.now().toString(36)
const ANUNCIO = '/profes/a2?utm_source=instagram&utm_medium=paid&utm_campaign=profes-2027-01&utm_content=a2-prueba'
/** `origen|ref|día|utm_source|utm_medium|utm_campaign|utm_content` (lib/origen.ts). */
const COOKIE = /^meta\|\|\d{4}-\d{2}-\d{2}\|instagram\|paid\|profes-2027-01\|a2-prueba$/

for (const ancho of [390, 1280] as const) {
  test.describe(`a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: 844 } })

    const DIR = carpetaDeCapturas(`l61-h2/${ancho}`)
    const DOCENTE_ID = `stg-l61h2-${SELLO}-${ancho}`
    const MATERIA = `E2E · L61 Geografía ${marca()}`
    const CURSO = `E2E · L61 2do B ${SELLO}`

    test.afterAll(async () => {
      const sql = await sqlDeStaging()
      await borrarTodo(sql, DOCENTE_ID) // los hitos se van con el usuario (ON DELETE CASCADE)
    })

    test('L61 · del anuncio a la primera tarea mandada, sin un error', async ({ page, context }) => {
      test.setTimeout(420_000)
      const sql = await sqlDeStaging()

      const errores: string[] = []
      page.on('pageerror', (e) => errores.push(`[excepción] ${page.url()} ${e.message}`))
      page.on('console', (m: ConsoleMessage) => {
        if (m.type() === 'error' && !esDeVercel(m)) errores.push(`[consola] ${page.url()} ${m.text()} ${m.location().url}`)
      })
      /** Ni un aviso de error a la vista (el anunciador de rutas de Next queda afuera de `main` y de los diálogos) ni en la consola. */
      async function sinErrores(paso: string) {
        const avisos = await page.locator('main [role="alert"]:visible, [role="dialog"] [role="alert"]:visible').allInnerTexts()
        expect(avisos.filter((t) => t.trim()), `avisos en pantalla · ${paso}`).toEqual([])
        expect(errores, `errores de consola · ${paso}`).toEqual([])
        await page.screenshot({ path: `${DIR}/${paso}.png` })
      }
      const cookieDeOrigen = async () => decodeURIComponent((await context.cookies()).find((c) => c.name === 'maestria_origen')?.value ?? '')

      await simularGeneracionConStream(page)
      // El aviso de la prueba aparece solo y tapa lo de abajo: se acepta, como haría la docente.
      await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (boton) => {
        await boton.click()
      })

      // ── 1 · Llega del anuncio ───────────────────────────────────────────────
      await page.goto(ANUNCIO)
      await expect(page.getByRole('heading', { level: 1, name: 'Las tareas salen solo con tu OK.' })).toBeVisible()
      expect(await cookieDeOrigen()).toMatch(COOKIE)
      const rechazarCookies = page.getByRole('button', { name: 'Rechazar' })
      if (await aparece(rechazarCookies, 3_000)) await rechazarCookies.click()
      await sinErrores('01-anuncio')

      // ── 2 · «Empezar gratis» → /sign-in con origen y UTM ────────────────────
      const empezar = contenido(page).locator('[data-empezar-profes]').first()
      await expect(empezar).toHaveText(/^Empezar gratis/)
      await empezar.click()
      await page.waitForURL(/\/sign-in\?/)
      expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({
        rol: 'docente',
        callbackUrl: '/teacher',
        origen: 'profes',
        utm_source: 'instagram',
        utm_medium: 'paid',
        utm_campaign: 'profes-2027-01',
        utm_content: 'a2-prueba',
      })
      await sinErrores('02-ingreso')

      // ── 3 · La cuenta nueva entra por el ingreso de desarrollo (en lugar de Google) ──
      await sql`
        INSERT INTO users (id, email, name, created_at, updated_at)
        VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba L61', NOW(), NOW())
      `
      await page.evaluate(() => localStorage.setItem('maestria-rol-elegido', 'docente')) // lo que deja el botón de Google
      await entrarConId(page, DOCENTE_ID)
      await page.goto('/')
      const soyDocente = page.getByRole('button', { name: /Soy docente/ })
      if (await aparece(soyDocente, 5_000)) await soyDocente.click()
      await page.getByRole('radio', { name: /Doy clases en un curso/ }).click()
      await page.waitForURL(/\/teacher/, { timeout: 60_000 })
      // La URL cambia antes de que termine la navegación (`router.refresh`): se espera el panel dibujado, o el `goto` de abajo la corta.
      await expect(contenido(page).locator('[data-sin-materia]')).toBeVisible({ timeout: 60_000 })
      expect(await cookieDeOrigen()).toMatch(COOKIE)
      await sinErrores('03-entro')

      // ── 4 · La materia, con el plan oficial (sin subir ningún archivo) ──────
      await page.goto('/teacher?seccion=materias')
      await page.getByRole('button', { name: 'Crear materia' }).first().click()
      const materia = page.getByRole('dialog', { name: 'Crear materia' })
      await materia.getByRole('button', { name: /Nivel Secundario/ }).click()
      await materia.getByRole('button', { name: '2do Año' }).click()
      await materia.getByRole('button', { name: 'Continuar' }).click()
      await materia.getByRole('button', { name: 'Geografía', exact: true }).click()
      await materia.getByRole('textbox', { name: 'Nombre de la materia' }).fill(MATERIA)
      await materia.getByRole('button', { name: 'Continuar' }).click()
      await materia.getByRole('button', { name: 'No, elegir del plan oficial' }).click()
      await materia.getByRole('button', { name: /Sumar toda la unidad: Dimensión Ambiental/ }).click()
      await materia.getByRole('button', { name: 'Continuar' }).click()
      await materia.getByRole('textbox', { name: 'Tu metodología de enseñanza' }).fill('Clases con mapas y casos reales.')
      await materia.getByRole('button', { name: 'Crear materia' }).click()
      await expect(materia).toBeHidden()
      await expect(page.getByText(MATERIA, { exact: true }).first()).toBeVisible()
      await sinErrores('04-materia')

      // ── 5 · El curso ────────────────────────────────────────────────────────
      await page.goto('/teacher?seccion=alumnos&vista=grupos&crear=grupo')
      const curso = page.getByRole('dialog', { name: /^Crear un (curso|grupo)$/ })
      await curso.getByRole('textbox', { name: /^Nombre del (curso|grupo)$/ }).fill(CURSO)
      await curso.getByRole('button', { name: /^Crear (curso|grupo)$/ }).click()
      await page.waitForURL(/\/teacher\/grupos\/\d+/, { timeout: 60_000 })
      await expect(page.getByText(CURSO).first()).toBeVisible()
      await sinErrores('05-curso')

      // ── 6 · Generar (IA simulada) y revisar ─────────────────────────────────
      await page.goto('/teacher?seccion=materias')
      const tarjeta = page
        .locator('div')
        .filter({ has: page.getByText(MATERIA, { exact: true }) })
        .filter({ has: page.getByRole('button', { name: 'Crear tarea' }) })
        .last()
      await tarjeta.getByRole('button', { name: 'Crear tarea' }).click()
      await page.getByRole('button', { name: /Unidad 1:/ }).first().click()
      await page.getByRole('button', { name: /^Generar la tarea/ }).click()
      await elegirYGenerar(page, 5)
      await expect(page.getByRole('heading', { name: 'Revisá y aprobá (5)' })).toBeVisible({ timeout: 60_000 })
      await sinErrores('06-revisar')

      // ── 7 · Guardar y mandar ────────────────────────────────────────────────
      await guardarYSeguir(page, 'Mandar la tarea')
      const mandar = page.getByRole('dialog', { name: 'Mandar la tarea' })
      await expect(mandar).toBeVisible({ timeout: 30_000 })
      await mandar.getByRole('button', { name: 'Mandar la tarea' }).click()
      await expect(page.getByRole('heading', { name: /^La tarea ya está en (el (grupo|curso)|la materia)\.$/ })).toBeVisible({ timeout: 60_000 })
      await sinErrores('07-mandada')

      const mandadas = (await sql`
        SELECT c.name FROM classroom_assignments a JOIN classrooms c ON c.id = a.classroom_id WHERE c.teacher_id = ${DOCENTE_ID}
      `) as { name: string }[]
      expect(mandadas).toEqual([{ name: CURSO }])

      // Los hitos se marcan después de responder (`after()`): se esperan. Sin la 064 no hay tabla y no se miran.
      const [tabla] = (await sql`SELECT to_regclass('hitos_docente') AS t`) as { t: string | null }[]
      if (tabla.t) {
        await expect
          .poll(async () => ((await sql`SELECT hito FROM hitos_docente WHERE user_id = ${DOCENTE_ID}`) as { hito: string }[]).map((h) => h.hito), { timeout: 30_000 })
          .toEqual(expect.arrayContaining(['primera_materia', 'primera_tarea']))
      }
    })
  })
}
