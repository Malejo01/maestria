import { expect, test, type Page, type Route } from '@playwright/test'
import { contenido, elegirYGenerar, marca, preguntasSimuladas, sqlDeStaging } from './ayudas'
import { borrarTodo, entrarDocente, sinPrimeraVez } from './ar1-ayudas'
import { cuerpoDeBloqueo, type ResumenDelPlan } from '../lib/planes'
import { ARMAR_TAREA, PLAN, REVISAR_CUESTIONARIO } from '../lib/textos'

/**
 * L63-2 (H2) · La primera tarea de una docente nueva cuando la generación falla, a 390 y 1280. La ruta de generación se
 * contesta en el navegador (USD 0): nunca llega al servidor. En cada falla se lee qué pasó y cómo seguir, el reintento pide
 * lo mismo que se había elegido y no queda ni borrador ni gasto. Datos `stg-l63h2-…@staging.invalid`; se borran al final.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l63-h2-con-fallas.spec.ts --workers=1
 */
const SELLO = Date.now().toString(36)
const RUTA = '**/api/generate-quiz'
const creadas: string[] = []
/** El plan gratis con las 10 tareas del mes ya usadas. */
const SIN_CUPO: ResumenDelPlan = {
  estado: 'gratis', nivel: null, cupo: 2, alumnos: 0, venceEl: null, diasRestantes: null, avisoDePruebaPendiente: false, cupoGratis: 2,
  topeCuestionarios: 10, cuestionarios: 10, docenteNuevo: true, tipo: 'particular', aulaCursos: 0, alumnosPorCurso: 0, permiteIndividual: true, permiteImprimirYMoodle: false, fundadoraDesde: null,
}

test.afterAll(async () => {
  const sql = await sqlDeStaging()
  for (const id of creadas) await borrarTodo(sql, id)
  const [q] = (await sql`SELECT COUNT(*)::int AS n FROM users WHERE id LIKE ${`stg-l63h2-${SELLO}%`}`) as { n: number }[]
  expect(q.n).toBe(0)
})

/** Una docente recién llegada con una materia, parada en «Armar la tarea» con la unidad elegida y 5 preguntas pedidas. */
async function docenteEnArmar(page: Page, etiqueta: string) {
  const sql = await sqlDeStaging()
  const id = `stg-l63h2-${SELLO}-${etiqueta}`
  creadas.push(id)
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${id}, ${`${id}@staging.invalid`}, 'Docente Prueba L63', 'DOCENTE', TRUE, 'curso', NOW(), NOW())`
  await sinPrimeraVez(page.context())
  await entrarDocente(page, id)
  const materia = await page.request.post('/api/teacher/programs', {
    data: {
      subjectName: `E2E · L63 ${marca()}`,
      units: [{ id: 'u1', name: 'Unidad 1: Números', topics: [{ id: 't1', name: 'Fracciones' }] }],
      pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con ejemplos.' },
      nivel: 'Secundario',
      grado: '1er Año',
      createdFrom: 'manual',
    },
  })
  expect(materia.ok(), await materia.text()).toBe(true)
  await page.goto('/teacher?seccion=tareas&armar=1')
  await page.getByRole('button', { name: /Unidad 1:/ }).first().click()
  return { sql, id }
}

async function generar(page: Page) {
  await page.getByRole('button', { name: /^Generar la tarea/ }).click()
  await elegirYGenerar(page, 5)
}

async function responderBien(ruta: Route) {
  const preguntas = preguntasSimuladas(5)
  const lineas = [
    { tipo: 'inicio', total: 5 },
    ...preguntas.map((pregunta, indice) => ({ tipo: 'pregunta', id: `q-l63-${indice + 1}`, indice, pregunta: { ...pregunta, id: `q-l63-${indice + 1}` } })),
    { tipo: 'fin', recibidas: 5, faltan: 0 },
  ]
  await ruta.fulfill({ status: 200, contentType: 'application/x-ndjson', body: lineas.map((l) => `${JSON.stringify(l)}\n`).join('') })
}

/** La primera vez falla como diga `falla`; la segunda responde. Devuelve los cuerpos pedidos. */
async function fallarUnaVez(page: Page, falla: (ruta: Route) => Promise<void>) {
  const cuerpos: unknown[] = []
  await page.route(RUTA, async (ruta) => {
    cuerpos.push(ruta.request().postDataJSON())
    await (cuerpos.length === 1 ? falla(ruta) : responderBien(ruta))
  })
  return cuerpos
}

async function sinBorradorNiGasto({ sql, id }: Awaited<ReturnType<typeof docenteEnArmar>>) {
  const [f] = (await sql`
    SELECT (SELECT COUNT(*) FROM teacher_quizzes WHERE user_id = ${id})::int AS borradores,
           (SELECT COUNT(*) FROM ai_usage_log WHERE user_id = ${id})::int AS usos
  `) as { borradores: number; usos: number }[]
  expect(f).toEqual({ borradores: 0, usos: 0 })
}

const sinDesborde = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'scroll horizontal').toBeLessThanOrEqual(0)

const llegaronLasCinco = (page: Page) => expect(page.getByRole('heading', { name: 'Revisá y aprobá (5)' })).toBeVisible({ timeout: 60_000 })

const FALLAS = [
  {
    nombre: 'error del servidor',
    clave: 'e500',
    falla: (r: Route) => r.fulfill({ status: 500, json: { questions: [], error: 'No pudimos armar las preguntas esta vez.' } }),
    titulo: REVISAR_CUESTIONARIO.sinPreguntas.titulo,
    cuerpo: 'No pudimos armar las preguntas esta vez.',
  },
  {
    nombre: 'la IA no responde (503)',
    clave: 'e503',
    falla: (r: Route) => r.fulfill({ status: 503, json: { error: 'La IA no responde ahora; probá en unos minutos.', codigo: 'ia_no_disponible' } }),
    titulo: REVISAR_CUESTIONARIO.sinPreguntas.iaNoDisponible.titulo,
    cuerpo: REVISAR_CUESTIONARIO.sinPreguntas.iaNoDisponible.cuerpo,
  },
  {
    nombre: 'se corta la conexión',
    clave: 'corte',
    falla: (r: Route) => r.abort('connectionreset'),
    titulo: REVISAR_CUESTIONARIO.sinPreguntas.titulo,
    cuerpo: null,
  },
  {
    nombre: 'el tiempo se agota (504 sin explicación)',
    clave: 'e504',
    falla: (r: Route) => r.fulfill({ status: 504, contentType: 'text/html', body: '<h1>Gateway Timeout</h1>' }),
    titulo: REVISAR_CUESTIONARIO.sinPreguntas.titulo,
    cuerpo: null,
  },
]

for (const ancho of [390, 1280] as const) {
  test.describe(`a ${ancho}`, () => {
    test.use({ viewport: { width: ancho, height: ancho === 390 ? 844 : 800 } })

    for (const f of FALLAS) {
      test(`${f.nombre}: dice qué pasó y reintenta lo mismo`, async ({ page }) => {
        test.setTimeout(240_000)
        const docente = await docenteEnArmar(page, `${f.clave}-${ancho}`)
        const cuerpos = await fallarUnaVez(page, f.falla)
        await generar(page)

        const aviso = contenido(page).locator('[data-revision-en-vivo] [role="alert"]')
        await expect(aviso.getByRole('heading', { name: f.titulo, exact: true })).toBeVisible({ timeout: 60_000 })
        // Sin explicación del servidor, igual dice cómo seguir.
        await expect(aviso).toContainText(f.cuerpo ?? /(Probá de nuevo|Reintentar)/)
        await expect(page.getByRole('button', { name: 'Listo: guardar' })).toHaveCount(0)
        await sinDesborde(page)
        await sinBorradorNiGasto(docente)

        await page.getByRole('button', { name: 'Reintentar', exact: true }).click()
        await llegaronLasCinco(page)
        expect(cuerpos).toHaveLength(2)
        expect(cuerpos[1]).toEqual(cuerpos[0])
      })
    }

    test('demasiados pedidos (429): espera el plazo y recién ahí ofrece reintentar', async ({ page }) => {
      test.setTimeout(240_000)
      const docente = await docenteEnArmar(page, `e429-${ancho}`)
      const mensaje = 'Hiciste muchos pedidos seguidos. Esperá unos segundos.'
      const cuerpos = await fallarUnaVez(page, (r) => r.fulfill({ status: 429, headers: { 'retry-after': '5' }, json: { error: mensaje } }))
      await generar(page)

      await expect(contenido(page).locator('[data-revision-en-vivo] [role="alert"]')).toContainText(mensaje, { timeout: 60_000 })
      const reintentar = page.getByRole('button', { name: 'Reintentar', exact: true })
      await expect(reintentar).toHaveCount(0)
      await sinBorradorNiGasto(docente)
      await reintentar.click({ timeout: 30_000 })
      await llegaronLasCinco(page)
      expect(cuerpos[1]).toEqual(cuerpos[0])
    })

    test('sin cupo (tope de tareas del gratis): abre el límite y lo elegido sigue', async ({ page }) => {
      test.setTimeout(240_000)
      const docente = await docenteEnArmar(page, `cupo-${ancho}`)
      const bloqueo = cuerpoDeBloqueo(SIN_CUPO, 'tope_cuestionarios', {})
      const cuerpos = await fallarUnaVez(page, (r) => r.fulfill({ status: 402, json: bloqueo }))
      await generar(page)

      const dialogo = page.getByRole('dialog')
      await expect(dialogo).toContainText(`${SIN_CUPO.topeCuestionarios}`, { timeout: 60_000 })
      await sinDesborde(page)
      await sinBorradorNiGasto(docente)
      await dialogo.getByRole('button', { name: PLAN.limite.volver, exact: true }).click()
      await expect(dialogo).toBeHidden()

      // La unidad elegida sigue: se vuelve a pedir sin tocarla.
      await generar(page)
      await llegaronLasCinco(page)
      expect(cuerpos[1]).toEqual(cuerpos[0])
    })

    test('recargar a mitad: avisa antes de perderlo y, si recarga, se puede volver a pedir', async ({ page }) => {
      test.setTimeout(240_000)
      const docente = await docenteEnArmar(page, `recarga-${ancho}`)
      let soltar!: () => void
      const espera = new Promise<void>((r) => (soltar = r))
      let pedidos = 0
      await page.route(RUTA, async (ruta) => {
        // El primero y el segundo quedan colgados hasta que se suelten; después responde.
        if (++pedidos === 1) await espera
        await responderBien(ruta).catch(() => {})
      })
      await generar(page)
      await expect.poll(() => pedidos).toBe(1)

      // La revisión ya está a la vista: recién ahí está puesto el aviso de salida.
      await expect(contenido(page).locator('[data-revision-en-vivo]').getByRole('heading', { name: 'Revisá y aprobá (5)', exact: true })).toBeVisible({ timeout: 60_000 })
      // Se queda en la página: el navegador pregunta antes.
      const primero = page.waitForEvent('dialog')
      void page.evaluate(() => setTimeout(() => location.reload(), 0))
      const aviso = await primero
      expect(aviso.type()).toBe('beforeunload')
      await aviso.dismiss()
      await expect(contenido(page).locator('[data-revision-en-vivo]')).toBeVisible()

      // Recarga igual.
      page.once('dialog', (d) => void d.accept())
      await Promise.all([page.waitForEvent('load'), page.evaluate(() => void setTimeout(() => location.reload(), 0))])
      soltar()
      await sinBorradorNiGasto(docente)

      // Lo elegido vuelve como estaba: no hace falta tocar el tema.
      await expect(contenido(page).getByText(ARMAR_TAREA.temasElegidos(1)).first()).toBeVisible({ timeout: 60_000 })
      const guardado = () => page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('maestria:armar:')).length)
      expect(await guardado()).toBe(1)
      await generar(page)
      await llegaronLasCinco(page)
      // Con la primera pregunta ya hay borrador: no queda nada en la pestaña.
      await expect.poll(guardado).toBe(0)
    })
  })
}
