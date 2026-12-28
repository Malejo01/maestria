import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion } from './az-ayudas'
import { BASE } from './base'
import { AUTODIDACTA as T, AUTODIDACTA_SIN_FECHA, ENCUESTA } from '../lib/textos'
import { SIMULACROS } from '../lib/autodidacta'

/**
 * L30 · «Me preparo solo»: lo que la pantalla empuja tiene que existir (C457 a C463), a 390 y 1280 px. SIN IA (USD 0):
 * materias creadas por la API, resultados, usos y pase sembrados por SQL; el único pedido de preguntas se contesta con un error
 * simulado y cualquier otra ruta de IA se corta.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l30-me-preparo-solo.spec.ts --workers=1
 *
 * Datos «eqa-l30e2e-» (una alumna ficticia por caso), que se borran en el `afterAll`.
 */
const PREFIJO = 'eqa-l30e2e-'
const SUFIJO = Date.now().toString(36)
const UNIDADES = [{ name: 'Unidad 1: La célula', topics: [{ name: 'Organelas' }, { name: 'Membrana' }] }]
const ANCHOS = [
  { ancho: 390, alto: 844 },
  { ancho: 1280, alto: 800 },
] as const

/** El día argentino de hoy corrido `n` días (AAAA-MM-DD). */
function dia(n: number): string {
  return new Date(Date.now() + n * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })
}

let sql: Awaited<ReturnType<typeof sqlDeStaging>>
const alumnas: string[] = []
const contextos: BrowserContext[] = []

test.beforeAll(async () => {
  sql = await sqlDeStaging()
})

test.afterAll(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  if (!sql || alumnas.length === 0) return
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ANY(${alumnas}::text[])`
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ANY(${alumnas}::text[])`
  await sql`DELETE FROM opiniones_materia WHERE user_id = ANY(${alumnas}::text[])`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${alumnas}::text[])`
  await sql`DELETE FROM users WHERE id = ANY(${alumnas}::text[])`
})

async function alumna(browser: Browser, caso: string, tam: (typeof ANCHOS)[number]): Promise<{ id: string; page: Page }> {
  const id = `${PREFIJO}${caso}-${tam.ancho}-${SUFIJO}`
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${id}, ${`${id}@example.com`}, 'Alumna Prueba AE', 'ALUMNO', true, NOW(), NOW())
  `
  alumnas.push(id)
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: tam.ancho, height: tam.alto }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(contexto)
  await sinPrimeraVez(contexto)
  // La guarda: ninguna ruta con un modelo detrás llega al servidor.
  for (const patron of ['**/api/generate-quiz', '**/api/curriculum/parse-program', '**/api/autodidacta/*/trabajo-practico', '**/api/quiz/grade-short-answer']) {
    await contexto.route(patron, (ruta) => ruta.abort())
  }
  const page = await contexto.newPage()
  await page.goto('/')
  await entrarConId(page, id)
  return { id, page }
}

/**
 * Una materia de la alumna. `examenEn` son los días hasta el examen (null: sin fecha); `conResultados`, un diagnóstico de ayer
 * con «Organelas» para reforzar; `practicas`, prácticas de ayer; `sinCupo`, las dos prácticas gratis ya usadas.
 */
async function materia(a: { id: string; page: Page }, opciones: { examenEn?: number | null; conResultados?: boolean; practicas?: number; sinCupo?: boolean; pase?: boolean } = {}): Promise<number> {
  const { examenEn = 20, conResultados = true, practicas = 0, sinCupo = false, pase = false } = opciones
  const res = await a.page.request.post('/api/autodidacta/materias', {
    data: { nombre: `E2E L30 · Biología ${alumnas.length}-${Math.random().toString(36).slice(2, 7)}`, fechaExamen: dia(20), unidades: UNIDADES, area: 'ciencias_naturales' },
  })
  expect(res.ok(), await res.text()).toBe(true)
  const id = ((await res.json()) as { id: number }).id
  // La fecha va por SQL: la API no deja crear una materia con el examen pasado.
  await sql`UPDATE teacher_programs SET fecha_examen = ${examenEn === null ? null : dia(examenEn)}::date, pase_hasta = ${pase ? dia(40) : null}::date WHERE id = ${id} AND user_id = ${a.id}`
  const por = JSON.stringify([
    { tema: 'Organelas', correctas: 0, total: 3 },
    { tema: 'Membrana', correctas: 1, total: 3 },
  ])
  if (conResultados) {
    await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${a.id}, ${id}, 'diagnostico', ${por}::jsonb, NOW() - INTERVAL '2 days')`
  }
  for (let i = 0; i < practicas; i++) {
    await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${a.id}, ${id}, 'practica', ${por}::jsonb, NOW() - INTERVAL '1 day')`
  }
  if (sinCupo) await sql`INSERT INTO autodidacta_usos (user_id, program_id, tipo) VALUES (${a.id}, ${id}, 'practica'), (${a.id}, ${id}, 'practica')`
  return id
}

async function abrir(page: Page, id: number, resto = '') {
  await page.goto(`/autodidacta/${id}${resto}`)
  await expect(contenido(page).locator(`[data-materia-autodidacta="${id}"]`)).toBeVisible({ timeout: 60_000 })
  await esperarHidratacion(page)
}

const plegado = (page: Page) => contenido(page).locator('[data-practicar-plegado]')
const formulario = (page: Page) => contenido(page).locator('[data-practicar-a-medida]')
const simulacro = (page: Page) => contenido(page).locator('section[aria-labelledby="simulacro"]')
/** El botón primario del sistema (components/sistema/boton.tsx): la superficie de acción. */
const PRIMARIO = /(^|\s)bg-accion(\s|$)/

async function sinDesborde(page: Page) {
  const { ancho, visible } = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect(ancho, 'desborde horizontal').toBeLessThanOrEqual(visible)
}

for (const tam of ANCHOS) {
  test.describe(`a ${tam.ancho}`, () => {
    test('C457 · sin cupo la lista no ofrece «Practicar hoy», tampoco en la semana del final', async ({ browser }) => {
      test.setTimeout(180_000)
      const a = await alumna(browser, 'c457', tam)
      const sinCupo = await materia(a, { sinCupo: true })
      const conCupo = await materia(a)
      const sinCupoEnLaSemana = await materia(a, { examenEn: 3, sinCupo: true })

      await a.page.goto('/autodidacta')
      const tarjeta = (id: number) => contenido(a.page).locator(`[data-materia="${id}"]`)
      await expect(tarjeta(conCupo).getByRole('link', { name: T.lista.practicarHoy })).toBeVisible({ timeout: 60_000 })
      for (const id of [sinCupo, sinCupoEnLaSemana]) {
        await expect(tarjeta(id).getByText(T.lista.sinCupo, { exact: true })).toBeVisible()
        await expect(tarjeta(id).getByRole('link', { name: T.lista.practicarHoy })).toHaveCount(0)
        await expect(tarjeta(id).getByText(T.abrir, { exact: true })).toBeVisible()
      }
      await expect(tarjeta(conCupo).getByText(T.lista.sinCupo)).toHaveCount(0)
      await sinDesborde(a.page)
    })

    test('C458 · pasado el examen ningún «Generar» va como primario, y el diagnóstico no se ofrece (C473)', async ({ browser }) => {
      test.setTimeout(180_000)
      const a = await alumna(browser, 'c458', tam)
      // Control: sin fecha y con «Todavía no sé» no hay otra acción del día: el plegado se abre y «Generar» es primario (C477).
      const sinFecha = await materia(a, { examenEn: null })
      await abrir(a.page, sinFecha)
      await contenido(a.page).getByRole('button', { name: AUTODIDACTA_SIN_FECHA.todaviaNo }).click()
      await expect(plegado(a.page)).toHaveAttribute('open', '')
      await expect(formulario(a.page).getByRole('button', { name: /^Generar/ })).toHaveClass(PRIMARIO)

      const vencida = await materia(a, { examenEn: -1 })
      await abrir(a.page, vencida)
      await expect(contenido(a.page).locator('[data-post-examen]')).toBeVisible()
      await plegado(a.page).locator('summary').click()
      const generar = formulario(a.page).getByRole('button', { name: /^Generar/ })
      await expect(generar).toBeEnabled()
      await expect(generar).not.toHaveClass(PRIMARIO)

      const vencidaSinResultados = await materia(a, { examenEn: -1, conResultados: false })
      await abrir(a.page, vencidaSinResultados)
      await expect(contenido(a.page).locator('[data-post-examen]')).toBeVisible()
      await expect(contenido(a.page).locator('[data-para-empezar]')).toHaveCount(0)
      await expect(contenido(a.page).getByRole('button', { name: T.hacerDiagnostico })).toHaveCount(0)
    })

    test('C459 · la encuesta va al pie, y no aparece en la semana del final ni el día del examen', async ({ browser }) => {
      test.setTimeout(180_000)
      const a = await alumna(browser, 'c459', tam)
      const lejos = await materia(a, { practicas: 2 })
      await abrir(a.page, lejos)
      const encuesta = contenido(a.page).locator('[data-encuesta="segunda_practica"]')
      await expect(encuesta.getByRole('heading', { name: ENCUESTA.segundaPractica.titulo })).toBeVisible({ timeout: 30_000 })
      expect(
        await encuesta.evaluate((el) => {
          const pagina = el.closest('[data-materia-autodidacta]')!
          return pagina.lastElementChild!.contains(el)
        }),
        'la encuesta es el último bloque de la página',
      ).toBe(true)
      expect((await encuesta.boundingBox())!.y).toBeGreaterThan((await contenido(a.page).locator('#progreso-unidades').boundingBox())!.y)

      for (const examenEn of [3, 0]) {
        const cerca = await materia(a, { practicas: 2, examenEn })
        // El servidor dice que le tocaría: es la pantalla la que no la muestra.
        const res = await a.page.request.get(`/api/autodidacta/${cerca}/opinion?momento=segunda_practica`)
        expect(await res.json()).toMatchObject({ pendiente: true })
        await abrir(a.page, cerca)
        await expect(contenido(a.page).locator('#progreso-unidades')).toBeVisible()
        await expect(contenido(a.page).locator('[data-encuesta="segunda_practica"]'), `a ${examenEn} días`).toHaveCount(0)
        await expect(a.page.getByRole('heading', { name: ENCUESTA.segundaPractica.titulo })).toHaveCount(0)
      }
    })

    test('C460 · «Elegí qué practicar» llega plegado (también sin fecha, C477), y abierto con ?practicar', async ({ browser }) => {
      test.setTimeout(180_000)
      const a = await alumna(browser, 'c460', tam)
      const id = await materia(a)
      await abrir(a.page, id)
      await expect(contenido(a.page).locator('[data-para-hoy]')).toBeVisible()
      await expect(plegado(a.page)).not.toHaveAttribute('open', /.*/)
      await expect(plegado(a.page).locator('summary')).toHaveText(T.practicar.titulo)
      await expect(plegado(a.page).locator('summary').getByRole('heading', { level: 2, name: T.practicar.titulo })).toBeVisible()
      // Un solo título: el formulario de adentro no repite el suyo.
      await expect(contenido(a.page).getByRole('heading', { name: T.practicar.titulo, includeHidden: true })).toHaveCount(1)
      await expect(formulario(a.page)).toBeHidden()
      await plegado(a.page).locator('summary').click()
      await expect(formulario(a.page).getByRole('button', { name: /^Generar/ })).toBeVisible()

      // Si falla la generación (simulada), queda abierto con el error.
      await a.page.route('**/api/generate-quiz', (ruta) => ruta.fulfill({ status: 500, json: { error: 'Falla simulada L30' } }))
      await formulario(a.page).getByRole('button', { name: /^Generar/ }).click()
      await expect(formulario(a.page).getByText('Falla simulada L30')).toBeVisible()
      await expect(plegado(a.page)).toHaveAttribute('open', '')

      await abrir(a.page, id, '?practicar')
      await expect(plegado(a.page)).toHaveAttribute('open', '')
      await expect(formulario(a.page)).toBeVisible()
      await expect(a.page).toHaveURL(new RegExp(`/autodidacta/${id}$`))

      // C477: sin fecha, poner la fecha es la acción del día.
      const sinFecha = await materia(a, { examenEn: null })
      await abrir(a.page, sinFecha)
      await expect(contenido(a.page).locator('[data-poner-la-fecha]')).toBeVisible()
      await expect(plegado(a.page)).not.toHaveAttribute('open', /.*/)
      await expect(formulario(a.page)).toBeHidden()
      await sinDesborde(a.page)
    })

    test('C461 · sin pase el simulacro no dibuja botones; con pase, sí', async ({ browser }) => {
      test.setTimeout(180_000)
      const a = await alumna(browser, 'c461a', tam)
      const sinPase = await materia(a)
      await abrir(a.page, sinPase)
      await expect(simulacro(a.page).getByRole('heading', { name: T.simulacro, exact: true })).toBeVisible()
      await expect(simulacro(a.page).getByText(T.simulacroDetalle)).toBeVisible()
      await expect(simulacro(a.page).getByText(T.conPaseSimulacros)).toBeVisible()
      await expect(simulacro(a.page).getByRole('button')).toHaveCount(0)

      const conPase = await materia(a, { pase: true })
      await abrir(a.page, conPase)
      await expect(simulacro(a.page).getByRole('button')).toHaveText(SIMULACROS.map((s) => T.empezarSimulacro(s.preguntas, s.minutos)))
    })

    test('C461 · sin cupo no hay formulario, el pase va debajo de «Para hoy» y el motivo se dice una vez', async ({ browser }) => {
      test.setTimeout(180_000)
      const a = await alumna(browser, 'c461b', tam)
      const id = await materia(a, { sinCupo: true })
      await abrir(a.page, id, '?practicar')
      const paraHoy = contenido(a.page).locator('[data-para-hoy]')
      await expect(paraHoy.locator('[data-sin-cupo-hoy]')).toContainText(T.sinCupoHoy(false).trim())
      await expect(formulario(a.page)).toHaveCount(0)
      await expect(plegado(a.page)).toHaveCount(0)
      const pase = contenido(a.page).locator('[data-pase="gratis"]')
      await expect(pase.getByRole('link', { name: /^Sacar el pase/ })).toBeVisible()
      expect(await paraHoy.evaluate((el) => Boolean(el.nextElementSibling?.querySelector('[data-pase="gratis"]'))), 'la caja del pase es lo que sigue a «Para hoy»').toBe(true)
      await expect(contenido(a.page).getByText(/Ya usaste/).and(a.page.locator(':not(.sr-only):not(.sr-only *)'))).toHaveCount(1)
      await expect(contenido(a.page).locator('button:disabled')).toHaveCount(0)
      await sinDesborde(a.page)
    })

    test('C462 · el día del examen la tarjeta lo dice y no ofrece «Practicar hoy»', async ({ browser }) => {
      test.setTimeout(180_000)
      const a = await alumna(browser, 'c462', tam)
      const id = await materia(a, { examenEn: 0 })
      await a.page.goto('/autodidacta')
      const tarjeta = contenido(a.page).locator(`[data-materia="${id}"]`)
      await expect(tarjeta.getByText(T.lista.muchaSuerte, { exact: true })).toBeVisible({ timeout: 60_000 })
      await expect(tarjeta.getByRole('link', { name: T.lista.practicarHoy })).toHaveCount(0)
    })

    test('C463 · el plan dice de qué es cada repaso y, sin materias, el código va debajo del alta', async ({ browser }) => {
      test.setTimeout(180_000)
      const a = await alumna(browser, 'c463', tam)

      await a.page.goto('/autodidacta')
      const alta = contenido(a.page).locator('form[aria-labelledby="nueva-materia"]')
      const codigo = contenido(a.page).getByRole('link', { name: T.tengoCodigo })
      await expect(alta).toBeVisible({ timeout: 60_000 })
      await expect(codigo).toBeVisible()
      const cajaAlta = (await alta.boundingBox())!
      expect((await codigo.boundingBox())!.y, 'el código va después del formulario').toBeGreaterThanOrEqual(cajaAlta.y + cajaAlta.height)

      // A 20 días y sin pase, los dos últimos días del plan son de repaso de lo flojo.
      const id = await materia(a)
      await abrir(a.page, id)
      const plan = contenido(a.page).locator('#plan-filas')
      const todo = contenido(a.page).getByRole('button', { name: T.verPlanCompleto })
      if (await todo.isVisible()) await todo.click()
      await expect(plan.getByText(/^Repaso · .*Organelas/).first()).toBeVisible()
      await expect(plan.getByText(T.diaDeRepaso, { exact: true })).toHaveCount(0)
      await expect(plan.getByText(T.diaDeSimulacro, { exact: true })).toHaveCount(0)
    })
  })
}
