import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { cobroFirmado, contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion } from './az-ayudas'
import { BASE } from './base'
import { AUTODIDACTA as T, AUTODIDACTA_SIN_FECHA, CURSOS_INSTITUTO } from '../lib/textos'

/**
 * L33 · El día del examen y el día después (C472 a C478, y C480 de L33-b), a 390 y 1280 px. SIN IA (USD 0): materias creadas por la API;
 * fecha, resultados, usos de práctica y pase sembrados por SQL (el diagnóstico usado, por `/uso` con el cobro firmado); nunca se aprieta «Generar» y las rutas de IA se cortan.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l33-el-dia-del-examen.spec.ts --workers=1
 *
 * Datos «eqa-l33e2e-» (una alumna ficticia por caso; para el curso y las ofertas, un instituto, un programa y una docente propios),
 * que se borran en el `afterAll`.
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
const docentes: string[] = []
const institutos: number[] = []
const programas: number[] = []

test.beforeAll(async () => {
  sql = await sqlDeStaging()
})

test.afterAll(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  if (!sql || alumnas.length === 0) return
  await sql`UPDATE teacher_programs SET curso_id = NULL WHERE user_id = ANY(${alumnas}::text[]) AND curso_id IS NOT NULL`
  // Contado ANTES de borrar a las personas (`ai_usage_log` se va en cascada).
  const [uso] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id = ANY(${alumnas}::text[])`) as { n: number }[]
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ANY(${alumnas}::text[])`
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ANY(${alumnas}::text[])`
  await sql`DELETE FROM opiniones_materia WHERE user_id = ANY(${alumnas}::text[])`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${alumnas}::text[])`
  await sql`DELETE FROM users WHERE id = ANY(${alumnas}::text[])`
  // Lo del instituto propio de la corrida, por id.
  await sql`DELETE FROM cursos_institucion WHERE institucion_id = ANY(${institutos}::int[])`
  await sql`DELETE FROM miembros_institucion WHERE institucion_id = ANY(${institutos}::int[])`
  await sql`DELETE FROM programas_compartidos WHERE id = ANY(${programas}::int[])`
  await sql`DELETE FROM instituciones WHERE id = ANY(${institutos}::int[])`
  await sql`DELETE FROM users WHERE id = ANY(${docentes}::text[])`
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

type Opciones = { examenEn?: number | null; conResultados?: boolean; practicas?: number; sinCupo?: boolean; pase?: boolean; flojos?: boolean; porTema?: { tema: string; correctas: number; total: number }[]; diagnosticoUsado?: boolean }

async function materia(a: { id: string; page: Page }, opciones: Opciones = {}): Promise<number> {
  const { examenEn = 20, conResultados = true, practicas = 0, sinCupo = false, pase = false, flojos = true, porTema, diagnosticoUsado = false } = opciones
  const res = await a.page.request.post('/api/autodidacta/materias', {
    data: { nombre: `E2E L33 · Biología ${Math.random().toString(36).slice(2, 7)}`, fechaExamen: dia(20), unidades: UNIDADES, area: 'ciencias_naturales' },
  })
  expect(res.ok(), await res.text()).toBe(true)
  const id = ((await res.json()) as { id: number }).id
  // La fecha va por SQL: la API no deja crear una materia con el examen pasado.
  await sql`UPDATE teacher_programs SET fecha_examen = ${examenEn === null ? null : dia(examenEn)}::date, pase_hasta = ${pase ? dia(40) : null}::date WHERE id = ${id} AND user_id = ${a.id}`
  const por = JSON.stringify(porTema ?? ['Organelas', 'Membrana'].map((tema) => ({ tema, correctas: flojos ? 0 : 3, total: 3 })))
  if (conResultados) {
    await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${a.id}, ${id}, 'diagnostico', ${por}::jsonb, NOW() - INTERVAL '2 days')`
  }
  for (let i = 0; i < practicas; i++) {
    await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${a.id}, ${id}, 'practica', ${por}::jsonb, NOW() - INTERVAL '1 day')`
  }
  if (sinCupo) await sql`INSERT INTO autodidacta_usos (user_id, program_id, tipo) VALUES (${a.id}, ${id}, 'practica'), (${a.id}, ${id}, 'practica')`
  // Los dos diagnósticos gratis (GRATIS en lib/autodidacta.ts), cobrados por el camino real (CQ1): la alumna respondió la primera
  // pregunta y no terminó. Cada cobro firmado va a `/uso`; no se siembra a mano (CS2).
  if (diagnosticoUsado) {
    for (let i = 0; i < 2; i++) {
      const uso = await a.page.request.post(`/api/autodidacta/${id}/uso`, { data: await cobroFirmado(a.id, id) })
      expect(await uso.json(), `cobro ${i + 1} del diagnóstico`).toMatchObject({ cobrado: true })
    }
  }
  return id
}

/** Un instituto propio de la corrida (calendario ficticio lejano) con un programa publicado de los mismos temas. */
async function instituto(marca: string): Promise<{ institutoId: number; programaId: number }> {
  const slug = `eqa-l33e2e-${marca}-${SUFIJO}`
  const calendario = [
    { tipo: 'mesa', nombre: 'Mesa de prueba L33', desde: '2031-02-08', hasta: '2031-03-12' },
    { tipo: 'cuatrimestre', nombre: 'Cuatrimestre de prueba L33', desde: '2031-03-15', hasta: '2031-07-02' },
  ]
  const temario = UNIDADES.map((u) => ({ id: 'u-1', name: u.name, topics: u.topics.map((t, i) => ({ id: `u-1-t-${i + 1}`, name: t.name })) }))
  const [inst] = (await sql`
    INSERT INTO instituciones (nombre, slug, descripcion, portal_activo, calendario)
    VALUES (${`Instituto Prueba L33 ${marca} ${SUFIJO}`}, ${slug}, '', TRUE, ${JSON.stringify(calendario)}::jsonb)
    RETURNING id
  `) as { id: number }[]
  institutos.push(Number(inst.id))
  const [prog] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id)
    VALUES (${`l33${marca}${SUFIJO}`.slice(0, 20)}, ${`Materia ficticia L33 ${marca}`}, 'Carrera ficticia', 1, 'Superior', ${JSON.stringify(temario)}::jsonb, 'publicado', ${`eqa-l33e2e-${SUFIJO}`}, NOW(), ${Number(inst.id)})
    RETURNING id
  `) as { id: number }[]
  programas.push(Number(prog.id))
  return { institutoId: Number(inst.id), programaId: Number(prog.id) }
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
      await expect(formulario(a.page).getByRole('button', { name: /^Empezar/ })).not.toHaveClass(PRIMARIO)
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
      // C538 · Sin cupo y faltando días la caja no tiene nada propio: no se dibuja.
      await expect(practica).toBeVisible()
      await expect(semana).toHaveCount(0)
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
      const generar = formulario(a.page).getByRole('button', { name: /^Empezar/ })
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
      // L58 (C695): con materias el encabezado invita a seguir.
      await expect(contenido(a.page).getByText(T.entradaConMaterias, { exact: true })).toBeVisible()
      for (let i = 0; i < 4; i++) await materia(a)
      await a.page.reload()
      await expect(contenido(a.page).locator('[data-materia]')).toHaveCount(5, { timeout: 60_000 })
      await expect(contenido(a.page).getByText(T.entradaDetalle, { exact: true })).toHaveCount(0)
    })

    test('C480 · pasado el examen, el aviso de temas sin datos no pide el diagnóstico (y si queda vacío no se dibuja)', async ({ browser }) => {
      test.setTimeout(180_000)
      const a = await alumna(browser, 'c480a', tam)
      const parrafo = contenido(a.page).locator('[data-sin-evaluar]')
      // Un tema bien practicado y el otro sin tocar: lo único que habría para decir es «hacé el diagnóstico».
      const soloSinEvaluar = { conResultados: false, practicas: 1, porTema: [{ tema: 'Organelas', correctas: 3, total: 3 }] }
      // Con una sola respuesta, además, ese tema tiene «pocas respuestas».
      const conPocas = { conResultados: false, practicas: 1, porTema: [{ tema: 'Organelas', correctas: 1, total: 1 }] }

      await abrir(a.page, await materia(a, soloSinEvaluar))
      await expect(parrafo).toContainText(T.sinDatosSinDiagnostico(1, 2))
      await abrir(a.page, await materia(a, { ...soloSinEvaluar, examenEn: -1 }))
      await expect(contenido(a.page).locator('#progreso-unidades')).toBeVisible()
      await expect(parrafo).toHaveCount(0)

      await abrir(a.page, await materia(a, { ...conPocas, examenEn: -1 }))
      await expect(parrafo).toHaveText(T.sinDatosAviso(0, 1))
      await expect(parrafo).not.toContainText(/diagnóstico/i)
    })

    test('C480 · con la fecha pedida y resultados, la sugerencia de la docente no es principal', async ({ browser }) => {
      test.setTimeout(180_000)
      const a = await alumna(browser, 'c480b', tam)
      const { institutoId, programaId } = await instituto(`s${tam.ancho}`)
      const docente = `${PREFIJO}docente-${tam.ancho}-${SUFIJO}`
      await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES (${docente}, ${`${docente}@example.com`}, 'Docente Prueba AE', 'DOCENTE', true, NOW(), NOW())`
      docentes.push(docente)
      await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${institutoId}, ${docente}, 'docente')`
      const sugerida = JSON.stringify({ temas: [{ id: 'u-1-t-1', nombre: 'Organelas' }] })
      const [curso] = (await sql`
        INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre, sugerencia, sugerida_el)
        VALUES (${institutoId}, ${docente}, ${programaId}, 'Curso Prueba L33', ${sugerida}::jsonb, NOW())
        RETURNING id
      `) as { id: number }[]
      const id = await materia(a, { examenEn: null })
      await sql`UPDATE teacher_programs SET programa_compartido_id = ${programaId}, curso_id = ${Number(curso.id)} WHERE id = ${id} AND user_id = ${a.id}`

      await abrir(a.page, id)
      const sugerencia = contenido(a.page).locator('[data-sugerencia-del-docente]')
      const practicar = sugerencia.getByRole('button', { name: CURSOS_INSTITUTO.sugerencia.practicar })
      const guardar = contenido(a.page).locator('[data-poner-la-fecha]').getByRole('button', { name: AUTODIDACTA_SIN_FECHA.boton })
      await expect(practicar).toBeEnabled({ timeout: 60_000 })
      await expect(guardar).toHaveClass(PRIMARIO)
      await expect(practicar).not.toHaveClass(PRIMARIO)

      // Control: sin la tarjeta de la fecha, la sugerencia vuelve a ser la principal.
      await contenido(a.page).getByRole('button', { name: AUTODIDACTA_SIN_FECHA.todaviaNo }).click()
      await expect(guardar).toHaveCount(0)
      await expect(practicar).toHaveClass(PRIMARIO)
      await sinDesborde(a.page)
    })

    test('C480 · pasado el examen y sin resultados, el plegado no llega abierto', async ({ browser }) => {
      test.setTimeout(180_000)
      const a = await alumna(browser, 'c480c', tam)
      const sinDiagnosticoDisponible = { conResultados: false, diagnosticoUsado: true }
      // Control: con el examen por delante y el diagnóstico ya usado, llega abierto.
      await abrir(a.page, await materia(a, sinDiagnosticoDisponible))
      await expect(plegado(a.page)).toHaveAttribute('open', '')

      await abrir(a.page, await materia(a, { ...sinDiagnosticoDisponible, examenEn: -1 }))
      await expect(contenido(a.page).locator('[data-post-examen]')).toBeVisible()
      await expect(plegado(a.page)).not.toHaveAttribute('open', /.*/)
      await expect(formulario(a.page)).toBeHidden()
    })

    test('C480 · el día del examen sin temas flojos la caja es neutra', async ({ browser }) => {
      test.setTimeout(180_000)
      const a = await alumna(browser, 'c480d', tam)
      const caja = contenido(a.page).locator('[data-semana-del-final="examen"]')
      await abrir(a.page, await materia(a, { examenEn: 0 }))
      await esDeAccion(caja)

      await abrir(a.page, await materia(a, { examenEn: 0, flojos: false }))
      await expect(caja.getByText(T.semanaDelFinal.hoyEsElExamenSinFlojos, { exact: true })).toBeVisible()
      await expect(caja.getByRole('button')).toHaveCount(0)
      await esNeutra(caja)
    })

    test('C480 · pasado el examen, «Gratis» no nombra el diagnóstico (ofertas simuladas)', async ({ browser }) => {
      test.setTimeout(180_000)
      const a = await alumna(browser, 'c480e', tam)
      /*
       * La línea «Gratis» después del examen solo se dibuja con los pases del instituto, y con el piloto vigente en el servidor no hay
       * ofertas. Se simulan en la relectura de la materia (la que sigue a «Cambiar el nombre»); el resto de la respuesta es el real.
       */
      const oferta = { alcance: 'mesa_materia', montoLista: 4000, monto: 4000, descuentoInstituto: null, turno: 'Mesa de prueba L33', hasta: '2031-03-12' }
      await a.page.route(/\/api\/autodidacta\/\d+$/, async (ruta) => {
        if (ruta.request().method() !== 'GET') return ruta.continue()
        const respuesta = await ruta.fetch()
        await ruta.fulfill({ response: respuesta, json: { ...((await respuesta.json()) as object), ofertas: [oferta] } })
      })
      const releerConOfertas = async (examenEn: number) => {
        await abrir(a.page, await materia(a, { examenEn, conResultados: false, practicas: 1 }))
        await contenido(a.page).locator('[data-ajustes-de-la-materia] > summary').click()
        await contenido(a.page).getByRole('button', { name: T.cambiarNombre }).click()
        await contenido(a.page).getByLabel(T.nombreDeLaMateria, { exact: true }).fill('E2E L33 · Biología renombrada')
        await contenido(a.page).getByRole('button', { name: T.guardarNombre }).click()
        await expect(contenido(a.page).getByRole('heading', { level: 1, name: 'E2E L33 · Biología renombrada' })).toBeVisible()
      }
      const caja = contenido(a.page).locator('[data-pase="gratis"]')

      // Control: con el examen por delante, lo gratis nombra el diagnóstico.
      await releerConOfertas(20)
      await expect(contenido(a.page).locator('[data-pases-del-instituto]')).toBeVisible()
      await expect(caja.getByText(T.gratis(2, true), { exact: true })).toBeVisible()

      await releerConOfertas(-1)
      await expect(contenido(a.page).locator('[data-pases-del-instituto]')).toBeVisible()
      await expect(caja.getByText(T.gratis(2, false), { exact: true })).toBeVisible()
      await expect(caja).not.toContainText(/diagnóstico/i)
    })
  })
}
