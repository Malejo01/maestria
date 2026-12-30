import { expect, test, type ConsoleMessage } from '@playwright/test'
import { aparece, borrarAlumnaNueva, contenido, entrarConId, marca, responderUna, simularGeneracion, sqlDeStaging } from './ayudas'
import { esperarHidratacion } from './az-ayudas'
import { carpetaDeCapturas } from './capturas'
import { AUTODIDACTA as T, CARGANDO, PAGAR } from '../lib/textos'

/**
 * L66-4 · «Me preparo solo» entero, desde /alumnos hasta la pantalla del pase, a 390, en un celular común y en el navegador de
 * Instagram, con los dos errores del camino: el programa que no se puede leer y la generación caída. Después de cada uno se
 * reintenta sin perder lo cargado. Lectura y generación simuladas en el navegador (USD 0); en /precios/pagar no se aprieta nada.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l66-autodidacta-hasta-el-pase.spec.ts --workers=1
 *
 * La cuenta (`eqa-l66-…@staging.invalid`) se crea en la base y se borra al final con todo lo suyo.
 */
const SELLO = Date.now().toString(36)
const UNIDADES = [
  { name: 'Unidad 1', topics: [{ name: 'El concepto de cultura' }, { name: 'Etnocentrismo y relativismo' }] },
  { name: 'Unidad 2', topics: [{ name: 'Familia y parentesco' }, { name: 'Ritos de paso' }] },
]
const INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 340.0.0.0.0'
const PEDIDO_A_META = /\/\/([^/]*\.)?(facebook\.(com|net)|fbcdn\.net)\/|fbevents/

for (const [celular, userAgent] of [['comun', undefined], ['instagram', INSTAGRAM]] as const) {
  test.describe(`en el navegador ${celular}`, () => {
    test.use({ viewport: { width: 390, height: 844 }, ...(userAgent ? { userAgent, isMobile: true, hasTouch: true } : {}) })

    const DIR = carpetaDeCapturas(`l66-autodidacta/${celular}`)
    const CUENTA = `eqa-l66-${SELLO}-${celular}`
    const MATERIA = `eqa L66 Antropología ${marca()}`

    test.afterAll(async () => borrarAlumnaNueva(CUENTA))

    test('L66 · de /alumnos al pase, con la lectura y la generación fallando una vez', async ({ page, context }) => {
      test.setTimeout(420_000)
      const sql = await sqlDeStaging()
      const excepciones: string[] = []
      const aMeta: string[] = []
      context.on('request', (pedido) => {
        if (PEDIDO_A_META.test(pedido.url())) aMeta.push(pedido.url())
      })
      page.on('pageerror', (e) => excepciones.push(`${page.url()} ${e.message}`))
      // Las fallas que se provocan dejan «Failed to load resource» en la consola: eso no cuenta.
      page.on('console', (m: ConsoleMessage) => {
        if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) excepciones.push(`[consola] ${page.url()} ${m.text()}`)
      })
      const paso = async (nombre: string) => {
        expect(excepciones, `errores · ${nombre}`).toEqual([])
        expect(aMeta, `pedidos a Meta · ${nombre}`).toEqual([])
        await page.screenshot({ path: `${DIR}/${nombre}.png` })
      }

      await simularGeneracion(page, { diagnostico: { userId: CUENTA } })
      // Registrada después: va primero. Falla lo que se le pida y, si no, sigue a la simulada.
      let caida: 'servidor' | 'red' | null = null
      await page.route('**/api/generate-quiz', (ruta) => {
        const falla = caida
        caida = null
        if (falla === 'red') return ruta.abort('internetdisconnected')
        if (falla === 'servidor') return ruta.fulfill({ status: 500, json: { questions: [], error: 'No pudimos armar las preguntas. Probá de nuevo.' } })
        return ruta.fallback()
      })
      let lecturas = 0
      await page.route('**/api/curriculum/parse-program', (ruta) =>
        ++lecturas === 1
          ? ruta.fulfill({ status: 422, json: { error: T.noSePudoLeer } })
          : ruta.fulfill({ json: { units: UNIDADES, area: 'sociales', areaConfianza: 0.9, extractionMethod: 'ai' } }),
      )

      // 1 · Alta desde /alumnos.
      await page.goto('/alumnos')
      await contenido(page).locator('[data-empezar-alumnos]').click()
      await page.waitForURL(/\/sign-in\?/)
      await esperarHidratacion(page)
      await paso('01-ingreso')
      await sql`INSERT INTO users (id, email, name, created_at, updated_at) VALUES (${CUENTA}, ${`${CUENTA}@staging.invalid`}, 'Alumna Prueba L66', NOW(), NOW())`
      await page.evaluate(() => localStorage.setItem('maestria-rol-elegido', 'alumno'))
      await entrarConId(page, CUENTA)
      await page.goto('/preparar')
      await page.waitForURL(/\/autodidacta/, { timeout: 60_000 })

      // 2 · El programa: primero ilegible; lo ya escrito queda y se puede volver a elegir.
      const nombre = page.getByLabel(T.nombre, { exact: true })
      const fecha = page.getByLabel(T.fechaExamen, { exact: true })
      const examen = new Date(Date.now() + 20 * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })
      await expect(nombre).toBeVisible({ timeout: 60_000 })
      await esperarHidratacion(page)
      await nombre.fill(MATERIA)
      await fecha.fill(examen)
      const archivo = { name: 'programa.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 programa de prueba') }
      await contenido(page).locator('input[type="file"]').setInputFiles(archivo)
      await expect(contenido(page).getByText(T.noSePudoLeer).first()).toBeVisible()
      await expect(nombre).toHaveValue(MATERIA)
      await expect(fecha).toHaveValue(examen)
      await expect(page.getByRole('button', { name: T.escribirTemas.boton })).toBeEnabled()
      await paso('02-programa-ilegible')
      await contenido(page).locator('input[type="file"]').setInputFiles([])
      await contenido(page).locator('input[type="file"]').setInputFiles(archivo)
      await expect(contenido(page).getByText(T.temasLeidos(2, 4), { exact: true })).toBeVisible()
      await expect(nombre).toHaveValue(MATERIA)
      await expect(fecha).toHaveValue(examen)
      await page.getByRole('button', { name: T.crear, exact: true }).click()
      await expect(page.getByRole('heading', { name: MATERIA })).toBeVisible({ timeout: 60_000 })
      await esperarHidratacion(page)
      const materia = new URL(page.url()).pathname
      const materiaId = Number(materia.split('/').pop())
      await paso('03-materia')

      // 3 · El diagnóstico: la generación caída, y al segundo intento sale.
      const diagnostico = page.getByRole('button', { name: T.hacerDiagnostico }).first()
      caida = 'servidor'
      await diagnostico.click()
      await expect(contenido(page).locator('[data-error-de-generacion]')).toBeVisible()
      await expect(diagnostico).toBeEnabled()
      await expect(page.getByRole('heading', { name: MATERIA })).toBeVisible()
      await paso('04-diagnostico-caido')
      await diagnostico.click()
      const verMiPlan = page.getByRole('link', { name: T.verMiPlan })
      for (let i = 0; i < 30 && !(await aparece(verMiPlan, 2_000)); i++) await responderUna(page)
      await verMiPlan.click()

      // 4 · El plan y la práctica de hoy, con la red cortada una vez.
      await expect(page.getByRole('heading', { name: T.plan })).toBeVisible({ timeout: 60_000 })
      await esperarHidratacion(page)
      await paso('05-plan')
      const practicar = page.getByRole('button', { name: T.practicaDeHoy })
      caida = 'red'
      await practicar.click()
      await expect(contenido(page).locator('[data-error-de-generacion]')).toBeVisible()
      await expect(practicar).toBeEnabled()
      await paso('06-practica-caida')
      await practicar.click()
      const volver = page.getByRole('link', { name: T.volverAMiPlan })
      for (let i = 0; i < 40 && !(await aparece(volver, 2_000)); i++) await responderUna(page)
      await volver.click()
      await expect(page.getByRole('heading', { name: T.plan })).toBeVisible({ timeout: 60_000 })

      // 5 · El tope: con la generación simulada el servidor no cuenta las prácticas; se anotan como las anotaría él.
      await sql`INSERT INTO autodidacta_usos (user_id, program_id, tipo) VALUES (${CUENTA}, ${materiaId}, 'practica'), (${CUENTA}, ${materiaId}, 'practica')`
      // El plan a veces navega desde el cliente después de `load`: el primer intento puede salir ERR_ABORTED.
      await expect(async () => void (await page.goto(materia))).toPass({ timeout: 60_000 })
      await expect(contenido(page).locator('[data-sin-cupo-hoy]')).toBeVisible({ timeout: 60_000 })
      await expect(practicar).toHaveCount(0)
      await paso('07-tope')

      // 6 · El pase: la tarjeta lleva al resumen, y del resumen se puede volver.
      const alPase = contenido(page).locator('[data-pase="gratis"] a[href^="/precios/pagar?plan=pase_alumno"]')
      await alPase.click()
      await expect(page).toHaveURL(/\/precios\/pagar\?plan=pase_alumno/)
      await expect(page.getByRole('heading', { name: PAGAR.titulo, level: 1 })).toBeVisible({ timeout: 60_000 })
      await expect(page.getByRole('textbox', { name: PAGAR.tenesUnCodigo })).toBeVisible({ timeout: 60_000 })
      await expect(contenido(page).getByText(CARGANDO.resumenDePago)).toHaveCount(0, { timeout: 60_000 })
      await paso('08-pase')
      // Sin forma de pagar en este entorno, el resumen lo dice y deja volver; con una, se vuelve con «atrás».
      const sinPago = contenido(page).getByText(PAGAR.todaviaNoSePuede)
      if (await sinPago.count()) await page.getByRole('link', { name: PAGAR.gracias.volverAMiMateria }).click()
      else await page.goBack()
      await expect(page.getByRole('heading', { name: MATERIA })).toBeVisible({ timeout: 60_000 })
    })
  })
}
