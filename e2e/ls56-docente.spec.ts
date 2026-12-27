import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, entrarDocente } from './ar1-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

/**
 * LS56 · Lo del lado docente de loop4 que hasta ahora sólo se vio en tests de componentes:
 *
 *  - LS21: el asistente de «Crear materia» / «Editar materia» arranca limpio en cada apertura y Esc devuelve el foco.
 *  - LS27: `/teacher?crear=materia` abre el asistente y limpia la URL; `&materia=<id>` elige esa materia y no la pisa.
 *  - LS43: `/aula/<código>` con y sin sesión, con a lo sumo 2 lecturas de `/api/auth/session` en dev.
 *
 * A 390 y 1280 px. Docente nuevo por corrida (`stg-ls56-…`, @staging.invalid) con dos materias y un grupo, todo con el prefijo
 * «E2E LS56» y borrado al final. Sin IA: las rutas de IA se abortan y se verifica que ninguna se llamó.
 *
 * Necesita `npm run dev:staging` en la dirección de E2E_BASE y `.env.staging.local`:
 *   npx playwright test e2e/ls56-docente.spec.ts
 */
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-ls56-${SUFIJO}`
const MATERIA_A = `E2E LS56 Materia A ${SUFIJO}`
const MATERIA_B = `E2E LS56 Materia B ${SUFIJO}`
const RUTAS_DE_IA = ['**/api/generate-quiz', '**/api/teacher/programs/extract', '**/api/teacher/programs/guide', '**/api/curriculum/parse-program', '**/api/explain-error', '**/api/quiz/grade-short-answer']

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>
let sql: Sql
let materiaA = 0
let codigoDelGrupo = ''
const llamadasDeIA: string[] = []

async function sinIA(contexto: BrowserContext) {
  for (const ruta of RUTAS_DE_IA) {
    await contexto.route(ruta, (r) => {
      llamadasDeIA.push(r.request().url())
      return r.abort()
    })
  }
}

/** En qué paso del asistente está: en el celular una línea «Paso 3 de 4 · Temario», en escritorio la barra con `aria-current`. */
async function pasoActual(dialogo: Locator, ancho: number, numero: number, nombre: string) {
  if (ancho < 640) await expect(dialogo.getByText(`Paso ${numero} de 4 · ${nombre}`)).toBeVisible()
  else await expect(dialogo.locator('[aria-current="step"]')).toContainText(nombre)
}

async function crearMateria(page: Page, nombre: string): Promise<number> {
  const r = await page.request.post('/api/teacher/programs', {
    data: {
      subjectName: nombre,
      units: [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema uno' }] }],
      pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios.', methodology: 'Clases con práctica.' },
      nivel: 'Secundario',
      grado: '1er Año',
      createdFrom: 'manual',
    },
  })
  expect(r.ok(), await r.text()).toBe(true)
  return ((await r.json()) as { program: { id: number } }).program.id
}

test.describe.configure({ mode: 'serial' })

test.beforeAll(async ({ browser }) => {
  sql = await sqlDeStaging()
  await crearDocente(sql, { id: DOCENTE_ID, nombre: 'Docente Prueba LS56', modalidad: 'curso', planPago: true, nivelPlan: 3 })
  const contexto = await browser.newContext({ baseURL: BASE })
  const page = await contexto.newPage()
  await entrarDocente(page, DOCENTE_ID)
  materiaA = await crearMateria(page, MATERIA_A)
  await crearMateria(page, MATERIA_B)
  const aula = await page.request.post('/api/teacher/classrooms', { data: { teacherProgramId: materiaA, name: `E2E LS56 Grupo ${SUFIJO}` } })
  expect(aula.ok(), await aula.text()).toBe(true)
  codigoDelGrupo = ((await aula.json()) as { classroom: { join_code: string } }).classroom.join_code
  await contexto.close()
})

test.afterAll(async () => {
  await borrarTodo(sql, DOCENTE_ID)
  expect(llamadasDeIA, 'ninguna ruta de IA se llamó').toEqual([])
})

for (const ancho of [390, 1280]) {
  test.describe(`LS56 · ${ancho} px`, () => {
    test.use({ viewport: { width: ancho, height: 844 } })

    test.beforeEach(async ({ page }) => {
      await sinIA(page.context())
      await entrarDocente(page, DOCENTE_ID)
    })

    test('LS21 · «Crear materia»: se escribe algo, se cierra y al reabrir arranca en blanco; Esc devuelve el foco', async ({ page }) => {
      await page.goto('/teacher?seccion=materias')
      const abrir = page.getByRole('button', { name: 'Crear materia' }).first()
      await expect(abrir).toBeVisible({ timeout: 60_000 })

      await abrir.click()
      let d = page.getByRole('dialog', { name: 'Crear materia' })
      await expect(d).toBeVisible()
      await d.getByRole('button', { name: /Nivel Secundario/ }).click()
      await d.getByRole('button', { name: '2do Año' }).click()
      await d.getByRole('button', { name: 'Continuar' }).click()
      const nombre = d.getByRole('textbox', { name: 'Nombre de la materia' })
      await nombre.fill('E2E LS56 se borra al cerrar')
      await expect(nombre).toHaveValue('E2E LS56 se borra al cerrar')

      await page.keyboard.press('Escape')
      await expect(d).toBeHidden({ timeout: 15_000 })
      await expect(abrir).toBeFocused()

      // Reabrir: sin nivel ni año ni nombre, otra vez en el primer paso.
      await abrir.click()
      d = page.getByRole('dialog', { name: 'Crear materia' })
      await expect(d).toBeVisible()
      // EQB29.3: lo escrito queda guardado en el dispositivo y se ofrece seguirlo; en blanco arranca con «Empezar de nuevo».
      await d.getByRole('button', { name: 'Empezar de nuevo' }).click()
      await expect(d.getByRole('button', { name: /Nivel Secundario/ })).toHaveAttribute('aria-pressed', 'false')
      await expect((d.getByRole('button', { name: 'Continuar' })).first()).toHaveAttribute('aria-disabled', 'true')
      await expect(d.getByRole('textbox', { name: 'Nombre de la materia' })).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expect(d).toBeHidden({ timeout: 15_000 })
      await expect(abrir).toBeFocused()
      await page.screenshot({ path: carpetaDeCapturas(`ls56/crear-reabierto-${ancho}.png`) })
    })

    test('LS21 · «Editar materia»: se cambia el nombre, se cierra sin guardar y al reabrir vuelve lo guardado', async ({ page }) => {
      await page.goto('/teacher?seccion=materias')
      const editar = page.getByRole('button', { name: new RegExp(`^Editar .*${MATERIA_A}`) }).first()
      await expect(editar).toBeVisible({ timeout: 60_000 })

      await editar.click()
      let d = page.getByRole('dialog', { name: 'Editar materia' })
      await expect(d).toBeVisible()
      // Tiene nivel y año guardados: abre en el temario.
      await pasoActual(d, ancho, 3, 'Temario')
      await d.getByRole('button', { name: 'Atrás' }).click()
      await pasoActual(d, ancho, 2, 'Materia')
      const nombre = d.getByRole('textbox', { name: 'Nombre de la materia' })
      await expect(nombre).toHaveValue(MATERIA_A)
      await nombre.fill('E2E LS56 cambiado sin guardar')

      await page.keyboard.press('Escape')
      await expect(d).toBeHidden({ timeout: 15_000 })
      await expect(editar).toBeFocused()

      await editar.click()
      d = page.getByRole('dialog', { name: 'Editar materia' })
      await expect(d).toBeVisible()
      // EQB29.3: los cambios sin guardar se ofrecen; con «Empezar de nuevo» vuelve lo guardado.
      await d.getByRole('button', { name: 'Empezar de nuevo' }).click()
      await pasoActual(d, ancho, 3, 'Temario')
      await d.getByRole('button', { name: 'Atrás' }).click()
      await expect(d.getByRole('textbox', { name: 'Nombre de la materia' })).toHaveValue(MATERIA_A)
      await page.keyboard.press('Escape')
      await expect(d).toBeHidden({ timeout: 15_000 })
      await page.screenshot({ path: carpetaDeCapturas(`ls56/editar-reabierto-${ancho}.png`) })
    })

    test('LS27 · `?crear=materia` abre el asistente, limpia la URL y recargar no lo reabre', async ({ page }) => {
      await page.goto('/teacher?crear=materia')
      const camino = page.getByRole('dialog', { name: '¿Cómo querés armar tu temario?' })
      await expect(camino).toBeVisible({ timeout: 60_000 })
      await expect(page).not.toHaveURL(/crear=materia/, { timeout: 15_000 })
      await page.screenshot({ path: carpetaDeCapturas(`ls56/crear-materia-url-${ancho}.png`) })

      await page.reload()
      await expect(page.getByRole('button', { name: 'Crear materia' }).first()).toBeVisible({ timeout: 60_000 })
      await expect(page.getByRole('dialog')).toHaveCount(0)
    })

    test('LS27 · `&materia=<id>` elige esa materia y, si el docente elige otra, sigue la suya aunque el panel relea', async ({ page }) => {
      await page.goto(`/teacher?seccion=tareas&armar=1&materia=${materiaA}`)
      const armar = page.getByRole('heading', { name: 'Armar la tarea' }).or(page.getByText('Armar la tarea')).first()
      await expect(armar).toBeVisible({ timeout: 60_000 })
      const materiaElegida = (nombre: string) => page.locator('main').getByText(nombre, { exact: true })
      await expect(materiaElegida(MATERIA_A)).toBeVisible()

      // El docente elige la otra.
      await page.getByRole('button', { name: 'Cambiar materia' }).click()
      await page.getByRole('button', { name: new RegExp(MATERIA_B) }).first().click()
      await expect(materiaElegida(MATERIA_B)).toBeVisible()

      // El panel relee las materias (el mismo evento que dispara «Ver la demo»): no vuelve a la de la URL.
      const relectura = page.waitForResponse((r) => r.url().includes('/api/teacher/programs') && r.request().method() === 'GET')
      await page.evaluate(() => window.dispatchEvent(new Event('maestria:ejemplo')))
      await relectura
      await page.waitForTimeout(800)
      await expect(materiaElegida(MATERIA_B)).toBeVisible()
      await expect(materiaElegida(MATERIA_A)).toHaveCount(0)
      await page.screenshot({ path: carpetaDeCapturas(`ls56/armar-materia-${ancho}.png`) })
    })

    test('LS43 · `/aula/<código>` con sesión de docente: se dibuja y la sesión se lee a lo sumo 2 veces', async ({ page }) => {
      const lecturas: string[] = []
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Network.enable')
      cdp.on('Network.requestWillBeSent', (e) => {
        if (new URL(e.request.url).pathname !== '/api/auth/session') return
        // Sólo lo que pide la página del aula: la anterior (/teacher, de `entrarDocente`) todavía puede estar terminando una lectura.
        if (!e.documentURL.includes('/aula/')) return
        const marcos = (e.initiator.stack?.callFrames ?? []).map((f) => f.functionName || '(anon)').slice(0, 8).join(' <- ')
        lecturas.push(`${Date.now() % 100000} ${marcos}`)
      })
      await page.goto(`/aula/${codigoDelGrupo}`)
      await expect(page.getByRole('heading', { name: MATERIA_A })).toBeVisible({ timeout: 60_000 })
      await page.waitForTimeout(3000)
      test.info().annotations.push({ type: 'lecturas de sesión en /aula', description: lecturas.join(' | ') })
      expect(lecturas.length, `lecturas de sesión: ${lecturas.length}`).toBeLessThanOrEqual(2)
      await page.screenshot({ path: carpetaDeCapturas(`ls56/aula-docente-${ancho}.png`) })
    })

    test('LS43 · `/aula/<código>` sin sesión: pide el nombre y la sesión se lee a lo sumo 2 veces', async ({ browser }) => {
      const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 844 } })
      const page = await contexto.newPage()
      const lecturas: string[] = []
      page.on('request', (r) => { if (new URL(r.url()).pathname === '/api/auth/session') lecturas.push(r.url()) })
      await page.goto(`/aula/${codigoDelGrupo}`)
      await expect(page.getByRole('heading', { name: MATERIA_A })).toBeVisible({ timeout: 60_000 })
      await expect(page.getByRole('button', { name: /^Entrar al (grupo|curso)$/ })).toBeVisible()
      await expect(page.getByText('Buscando el grupo…')).toHaveCount(0)
      await page.waitForTimeout(3000)
      expect(lecturas.length, `lecturas de sesión: ${lecturas.length}`).toBeLessThanOrEqual(2)
      await page.screenshot({ path: carpetaDeCapturas(`ls56/aula-sin-sesion-${ancho}.png`) })
      await contexto.close()
    })
  })
}
