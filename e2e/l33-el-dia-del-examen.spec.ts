import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion } from './az-ayudas'
import { BASE } from './base'
import { AUTODIDACTA as T, AUTODIDACTA_SIN_FECHA } from '../lib/textos'

/**
 * L33 · El día del examen y el día después (C472 a C478), a 390 y 1280 px. SIN IA (USD 0): materias creadas por la API;
 * fecha, resultados, usos y pase sembrados por SQL; nunca se aprieta «Generar» y las rutas de IA se cortan.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l33-el-dia-del-examen.spec.ts --workers=1
 *
 * Datos «eqa-l33e2e-» (una alumna ficticia por caso), que se borran en el `afterAll`.
 */
const PREFIJO = 'eqa-l33e2e-'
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
  // Contado ANTES de borrar a las personas (`ai_usage_log` se va en cascada).
  const [uso] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id = ANY(${alumnas}::text[])`) as { n: number }[]
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ANY(${alumnas}::text[])`
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ANY(${alumnas}::text[])`
  await sql`DELETE FROM opiniones_materia WHERE user_id = ANY(${alumnas}::text[])`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${alumnas}::text[])`
  await sql`DELETE FROM users WHERE id = ANY(${alumnas}::text[])`
  expect(uso.n, 'IA en 0 para las alumnas del spec').toBe(0)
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

async function materia(a: { id: string; page: Page }, opciones: { examenEn?: number | null; conResultados?: boolean; practicas?: number; sinCupo?: boolean; pase?: boolean; flojos?: boolean } = {}): Promise<number> {
  const { examenEn = 20, conResultados = true, practicas = 0, sinCupo = false, pase = false, flojos = true } = opciones
  const res = await a.page.request.post('/api/autodidacta/materias', {
    data: { nombre: `E2E L33 · Biología ${Math.random().toString(36).slice(2, 7)}`, fechaExamen: dia(20), unidades: UNIDADES, area: 'ciencias_naturales' },
  })
  expect(res.ok(), await res.text()).toBe(true)
  const id = ((await res.json()) as { id: number }).id
  // La fecha va por SQL: la API no deja crear una materia con el examen pasado.
  await sql`UPDATE teacher_programs SET fecha_examen = ${examenEn === null ? null : dia(examenEn)}::date, pase_hasta = ${pase ? dia(40) : null}::date WHERE id = ${id} AND user_id = ${a.id}`
  const por = JSON.stringify(['Organelas', 'Membrana'].map((tema) => ({ tema, correctas: flojos ? 0 : 3, total: 3 })))
  if (conResultados) {
    await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${a.id}, ${id}, 'diagnostico', ${por}::jsonb, NOW() - INTERVAL '2 days')`
  }
  for (let i = 0; i < practicas; i++) {
    await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${a.id}, ${id}, 'practica', ${por}::jsonb, NOW() - INTERVAL '1 day')`
  }
  if (sinCupo) await sql`INSERT INTO autodidacta_usos (user_id, program_id, tipo) VALUES (${a.id}, ${id}, 'practica'), (${a.id}, ${id}, 'practica')`
  return id
}

async function abrir(page: Page, id: number) {
  await page.goto(`/autodidacta/${id}`)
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

/** C475: la caja neutra (borde de 1 px, superficie de tarjeta), sin el marco de acción. */
async function esNeutra(caja: Locator) {
  await expect(caja).toHaveClass(/(^|\s)border-borde(\s|$)/)
  await expect(caja).toHaveClass(/(^|\s)bg-superficie-tarjeta(\s|$)/)
  await expect(caja).not.toHaveClass(/border-accion|bg-accion-tenue/)
  await expect(caja).toHaveCSS('border-top-width', '1px')
}

async function esDeAccion(caja: Locator) {
  await expect(caja).toHaveClass(/(^|\s)border-accion(\s|$)/)
  await expect(caja).toHaveClass(/(^|\s)bg-accion-tenue(\s|$)/)
  await expect(caja).toHaveCSS('border-top-width', '2px')
}

for (const tam of ANCHOS) {
  test.describe(`a ${tam.ancho}`, () => {
    test('C472 · el día del examen sin cupo el título no pide repasar', async ({ browser }) => {
      test.setTimeout(180_000)
      const a = await alumna(browser, 'c472', tam)
      const caja = contenido(a.page).locator('[data-semana-del-final="examen"]')

      // Control: con cupo se pide repasar y está el botón.
      await abrir(a.page, await materia(a, { examenEn: 0 }))
      await expect(caja.getByText(T.semanaDelFinal.hoyEsElExamen, { exact: true })).toBeVisible()
      await expect(caja.getByRole('button', { name: T.semanaDelFinal.repasarLoFlojo })).toBeVisible()

      await abrir(a.page, await materia(a, { examenEn: 0, sinCupo: true }))
      await expect(caja.getByText(T.semanaDelFinal.hoyEsElExamenSinCupo, { exact: true })).toBeVisible()
      await expect(caja.getByText(T.semanaDelFinal.hoyEsElExamen, { exact: true })).toHaveCount(0)
      await expect(caja).not.toContainText(/repas/i)
      await expect(caja.getByRole('button')).toHaveCount(0)
      await esNeutra(caja)
      await sinDesborde(a.page)
    })

    test('C473 · pasado el examen no se ofrece el diagnóstico, ni en la materia ni en la lista', async ({ browser }) => {
      test.setTimeout(180_000)
      const a = await alumna(browser, 'c473', tam)
      const futura = await materia(a, { conResultados: false })
      const vencida = await materia(a, { conResultados: false, examenEn: -1 })
      // Con prácticas y sin diagnóstico hay otra tarjeta que lo ofrece (la de «Diagnóstico inicial»).
      const vencidaConPracticas = await materia(a, { conResultados: false, practicas: 1, examenEn: -1 })
      const botonDelDiagnostico = contenido(a.page).getByRole('button', { name: T.hacerDiagnostico })

      await a.page.goto('/autodidacta')
      const tarjeta = (id: number) => contenido(a.page).locator(`[data-materia="${id}"]`)
      const enLaLista = { name: T.lista.empezarConElDiagnostico }
      await expect(tarjeta(futura).getByRole('link', enLaLista)).toBeVisible({ timeout: 60_000 })
      await expect(tarjeta(vencida)).toBeVisible()
      await expect(tarjeta(vencida).getByRole('link', enLaLista)).toHaveCount(0)
      await expect(tarjeta(vencidaConPracticas).getByRole('link', enLaLista)).toHaveCount(0)

      // Control: con el examen por delante, «Para empezar» está.
      await abrir(a.page, futura)
      await expect(contenido(a.page).locator('[data-para-empezar]')).toBeVisible()
      await expect(botonDelDiagnostico).toBeVisible()

      await abrir(a.page, vencida)
      await expect(contenido(a.page).locator('[data-post-examen]')).toBeVisible()
      await expect(contenido(a.page).locator('[data-para-empezar]')).toHaveCount(0)
      await expect(botonDelDiagnostico).toHaveCount(0)
      await expect(contenido(a.page).getByRole('heading', { name: T.diagnostico, includeHidden: true })).toHaveCount(0)
      await expect(plegado(a.page).locator('summary')).toHaveText(T.practicar.titulo)
      await expect(plegado(a.page).locator('summary').getByRole('heading', { level: 2, name: T.practicar.titulo })).toBeVisible()
      await expect(contenido(a.page).getByText(T.practicarSinDiagnostico)).toHaveCount(0)
      await expect(plegado(a.page)).not.toHaveAttribute('open', /.*/)
      await plegado(a.page).locator('summary').click()
      await expect(formulario(a.page).getByRole('button', { name: /^Generar/ })).not.toHaveClass(PRIMARIO)
      await expect(contenido(a.page).getByRole('heading', { name: T.practicar.titulo, includeHidden: true })).toHaveCount(1)
      await sinDesborde(a.page)

      await abrir(a.page, vencidaConPracticas)
      await expect(contenido(a.page).locator('#progreso-unidades')).toBeVisible()
      await expect(botonDelDiagnostico).toHaveCount(0)
      await expect(contenido(a.page).getByRole('heading', { name: T.diagnostico, includeHidden: true })).toHaveCount(0)
    })

    test('C474 · pasado el examen y sin pase no hay sección de simulacro', async ({ browser }) => {
      test.setTimeout(180_000)
      const a = await alumna(browser, 'c474', tam)
      for (const conResultados of [true, false]) {
        await abrir(a.page, await materia(a, { examenEn: -1, conResultados }))
        await expect(contenido(a.page).locator('[data-post-examen]')).toBeVisible()
        await expect(simulacro(a.page), `vencida sin pase, resultados: ${conResultados}`).toHaveCount(0)
        await expect(contenido(a.page).getByText(T.conPaseSimulacros)).toHaveCount(0)
      }
      // Controles: con el examen por delante la sección está aunque no haya pase; vencido con pase, también.
      await abrir(a.page, await materia(a))
      await expect(simulacro(a.page)).toBeVisible()
      await abrir(a.page, await materia(a, { examenEn: -1, pase: true }))
      await expect(simulacro(a.page).getByRole('button').first()).toBeVisible()
    })

    test('C475 · sin cupo, «Para hoy» y la caja de la semana del final son neutras', async ({ browser }) => {
      test.setTimeout(180_000)
      const a = await alumna(browser, 'c475', tam)
      const practica = contenido(a.page).locator('[data-practica-de-hoy]')
      const semana = contenido(a.page).locator('[data-semana-del-final]')

      // Controles con cupo.
      await abrir(a.page, await materia(a))
      await esDeAccion(practica)
      await abrir(a.page, await materia(a, { examenEn: 3 }))
      await esDeAccion(semana)

      await abrir(a.page, await materia(a, { sinCupo: true }))
      await esNeutra(practica)
      await expect(practica.locator('[data-sin-cupo-hoy]')).toHaveText(`${T.sinCupoHoy(false)}${T.sinCupoHoyEnlace}.`)
      await expect(practica.getByRole('button')).toHaveCount(0)

      await abrir(a.page, await materia(a, { examenEn: 3, sinCupo: true }))
      await esNeutra(semana)
      await esNeutra(practica)
      await expect(semana.getByRole('button')).toHaveCount(0)
      await expect(practica.locator('[data-sin-cupo-hoy]')).toBeVisible()
      await sinDesborde(a.page)
    })

    test('C477 · sin fecha el plegado llega cerrado y al abrirlo «Generar» es secundario (C476)', async ({ browser }) => {
      test.setTimeout(180_000)
      const a = await alumna(browser, 'c477', tam)
      await abrir(a.page, await materia(a, { examenEn: null }))
      const laFecha = contenido(a.page).locator('[data-poner-la-fecha]')
      await expect(laFecha.getByRole('button', { name: AUTODIDACTA_SIN_FECHA.boton })).toHaveClass(PRIMARIO)
      await expect(plegado(a.page)).not.toHaveAttribute('open', /.*/)
      await expect(formulario(a.page)).toBeHidden()
      await expect(plegado(a.page).locator('summary')).toHaveClass(/(^|\s)rounded-lg(\s|$)/)
      await plegado(a.page).locator('summary').click()
      const generar = formulario(a.page).getByRole('button', { name: /^Generar/ })
      await expect(generar).toBeEnabled()
      await expect(generar).not.toHaveClass(PRIMARIO)
      // C476: el plegado ya es la caja.
      await expect(formulario(a.page)).toHaveCSS('border-top-width', '0px')
      await expect(formulario(a.page)).toHaveCSS('padding-top', '0px')
      await expect(formulario(a.page)).toHaveCSS('padding-left', '0px')
      // Un solo principal a la vista: el de la fecha.
      await expect(contenido(a.page).locator('button.bg-accion, a.bg-accion').filter({ visible: true })).toHaveText([AUTODIDACTA_SIN_FECHA.boton])
      await sinDesborde(a.page)
    })

    test('C478 · con el tope de materias la lista no invita a subir otra', async ({ browser }) => {
      test.setTimeout(180_000)
      const a = await alumna(browser, 'c478', tam)
      const primera = await materia(a)
      await a.page.goto('/autodidacta')
      await expect(contenido(a.page).locator(`[data-materia="${primera}"]`)).toBeVisible({ timeout: 60_000 })
      await expect(contenido(a.page).getByText(T.entradaDetalle, { exact: true })).toBeVisible()
      for (let i = 0; i < 4; i++) await materia(a)
      await a.page.reload()
      await expect(contenido(a.page).locator('[data-materia]')).toHaveCount(5, { timeout: 60_000 })
      await expect(contenido(a.page).getByText(T.entradaDetalle, { exact: true })).toHaveCount(0)
    })
  })
}
