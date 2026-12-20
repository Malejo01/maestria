import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { esperarHidratacion, hacerLaTarea, invitadoEnElGrupo, TEMAS } from './az-ayudas'
import { borrarTodo, crearDocente } from './ar1-ayudas'
import { carpetaDeCapturas } from './capturas'

/**
 * LS170 · Mide y captura lo que arregló LS170/LS170b contra :3000: la ficha en modalidad curso (encabezado «Última actividad», miga
 * «Cursos», «Lo que hizo» con «N temas» a 390), la planilla de alumnos y «Esta semana» a 1280 con el botón flotante de reportar.
 * Capturas en docs/capturas/ls170/; datos ficticios `stg-ls170-…`, borrados al final. Necesita `npm run dev:staging` en :3000.
 *
 *   npx playwright test e2e/ls170-capturas.spec.ts --workers=1 --output=<carpeta>
 */
const CARPETA = carpetaDeCapturas('ls170')
const SUFIJO = Date.now().toString(36)
const DOCENTE = `stg-ls170-curso-${SUFIJO}`
const medidas: Record<string, unknown> = {}
mkdirSync(CARPETA, { recursive: true })

async function ponerModo(page: Page, modo: 'claro' | 'oscuro') {
  await page.evaluate((m) => {
    try {
      localStorage.setItem('maestria-tema', m)
    } catch {
      /* sin storage */
    }
    document.documentElement.setAttribute('data-theme', m)
  }, modo)
  await page.waitForTimeout(250)
}

async function foto(page: Page, nombre: string, ancho: number, completa = true) {
  await page.setViewportSize({ width: ancho, height: ancho < 600 ? 844 : 800 })
  await page.waitForTimeout(300)
  for (const modo of ['claro', 'oscuro'] as const) {
    await ponerModo(page, modo)
    await page.screenshot({ path: `${CARPETA}/${nombre}-${ancho}-${modo}.png`, fullPage: completa })
  }
  await ponerModo(page, 'claro')
}

/** Las 20 preguntas que espera `hacerLaTarea` (az-ayudas): 8 de «bien», 6 de «regular» y 6 de «flojo». */
function preguntas() {
  const claves = [['bien', 't1', 8], ['regular', 't2', 6], ['flojo', 't3', 6]] as const
  return claves.flatMap(([clave, id, total]) =>
    Array.from({ length: total }, (_, i) => ({
      id: `ls170-${clave}-${i + 1}`,
      type: 'multiple_choice',
      topic: id,
      topicName: TEMAS[clave],
      question: `${TEMAS[clave]} (${i + 1}): ¿cuál es la respuesta?`,
      options: ['Opción acertada', 'Opción errada uno', 'Opción errada dos', 'Opción errada tres'],
      correctAnswer: 0,
      explanation: 'Es la acertada.',
    })),
  )
}

test('LS170 · ficha en modalidad curso, planilla y «Esta semana» con el botón flotante', async ({ page, browser }) => {
  test.setTimeout(900_000)
  const sql = await sqlDeStaging()
  const ids: string[] = []
  const contextos: BrowserContext[] = []
  try {
    await crearDocente(sql, { id: DOCENTE, nombre: 'Docente Prueba LS170', modalidad: 'curso', planPago: true, nivelPlan: 5 })
    await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => b.click())
    await page.goto('/')
    await entrarConId(page, DOCENTE)
    const temas = [{ id: 't1', name: TEMAS.bien }, { id: 't2', name: TEMAS.regular }, { id: 't3', name: TEMAS.flojo }]
    const materia = `E2E LS170 Matemática ${SUFIJO}`
    const programa = await page.request.post('/api/teacher/programs', {
      data: {
        subjectName: materia,
        units: [{ id: 'u1', name: 'Unidad 1: Fracciones', topics: temas }],
        pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con ejemplos y práctica guiada.' },
        nivel: 'Secundario',
        grado: '1er Año',
        createdFrom: 'manual',
      },
    })
    expect(programa.ok(), await programa.text()).toBe(true)
    const programaId = ((await programa.json()) as { program: { id: number } }).program.id
    const aula = await page.request.post('/api/teacher/classrooms', { data: { teacherProgramId: programaId, name: `E2E LS170 1.º A ${SUFIJO}` } })
    expect(aula.ok(), await aula.text()).toBe(true)
    const { id: grupoId, join_code: codigo } = ((await aula.json()) as { classroom: { id: number; join_code: string } }).classroom
    const qs = preguntas()
    const quiz = await page.request.post('/api/teacher/quizzes', {
      data: { teacherProgramId: programaId, title: `E2E LS170 Tarea de fracciones ${SUFIJO}`, subjectName: materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: qs.length, questions: qs },
    })
    expect(quiz.ok(), await quiz.text()).toBe(true)
    const quizId = ((await quiz.json()) as { quiz: { id: number } }).quiz.id
    const asignada = await page.request.post(`/api/teacher/classrooms/${grupoId}/assignments`, { data: { teacherQuizId: quizId } })
    expect(asignada.ok(), await asignada.text()).toBe(true)

    const ana = await invitadoEnElGrupo(browser, codigo, 'Ana Prueba LS170')
    const beto = await invitadoEnElGrupo(browser, codigo, 'Beto Prueba LS170')
    contextos.push(ana.contexto, beto.contexto)
    ids.push(ana.id, beto.id)
    await hacerLaTarea(await ana.contexto.newPage(), materia)

    // ── La ficha de Ana (curso): encabezado, miga y «Lo que hizo» ──────────────
    await page.goto(`/teacher/alumnos/${encodeURIComponent(ana.id)}`)
    await esperarHidratacion(page)
    for (const ancho of [390, 1280]) {
      await page.setViewportSize({ width: ancho, height: ancho < 600 ? 844 : 800 })
      await page.waitForTimeout(300)
      const encabezado = (await page.locator('#contenido header').first().innerText()).replace(/\s+/g, ' ')
      const miga = (await page.getByRole('navigation', { name: 'Dónde estás' }).innerText()).replace(/\s+/g, ' ')
      medidas[`ficha${ancho}`] = { encabezado, miga }
      expect(encabezado, 'el encabezado dice «Última actividad»').toContain('Última actividad')
      expect(encabezado).not.toContain('Última práctica')
      expect(miga, 'la miga se llama como la barra').toContain('Cursos')
      const columna = page.getByRole('columnheader', { name: 'Temas' })
      const enCelular = page.locator('[data-temas-en-celular]').first()
      if (ancho < 640) {
        await expect(columna).toBeHidden()
        await expect(enCelular).toBeVisible()
        medidas.temasEnCelular = (await enCelular.innerText()).trim()
        expect(medidas.temasEnCelular).toMatch(/^\d+ temas?$/)
      } else {
        await expect(columna).toBeVisible()
        await expect(enCelular).toBeHidden()
      }
      const desborde = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }))
      medidas[`desborde${ancho}`] = desborde
      await foto(page, 'ficha-curso', ancho)
    }

    // ── La planilla de alumnos: «Última actividad» ─────────────────────────────
    await page.goto('/teacher?seccion=alumnos&vista=alumnos')
    await esperarHidratacion(page)
    for (const ancho of [390, 1280]) await foto(page, 'lista-de-alumnos', ancho)
    await page.getByRole('button', { name: 'Planilla', exact: true }).click()
    await expect(page.getByRole('columnheader', { name: 'Última actividad' })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole('columnheader', { name: 'Última práctica' })).toHaveCount(0)
    for (const ancho of [390, 1280]) await foto(page, 'planilla-de-alumnos', ancho)

    // ── «Esta semana» a 1280 con el botón flotante ─────────────────────────────
    await page.goto('/teacher')
    await esperarHidratacion(page)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.waitForTimeout(1500)
    const copiar = page.getByRole('button', { name: 'Copiar el mensaje' }).first()
    await copiar.scrollIntoViewIfNeeded()
    await copiar.evaluate((el) => el.scrollIntoView({ block: 'end' }))
    await page.waitForTimeout(400)
    const flotante = page.getByRole('button', { name: /Reportar|¿Algo no anduvo/ }).last()
    const cb = await copiar.boundingBox()
    const fb = await flotante.boundingBox()
    medidas.estaSemana1280 = { botonCopiar: cb, flotante: fb }
    if (cb && fb) expect(cb.x + cb.width, 'el botón de copiar no queda bajo el flotante').toBeLessThanOrEqual(fb.x + 0.5)
    for (const modo of ['claro', 'oscuro'] as const) {
      await ponerModo(page, modo)
      await page.screenshot({ path: `${CARPETA}/esta-semana-boton-flotante-1280-${modo}.png` })
    }
    await ponerModo(page, 'claro')
  } finally {
    writeFileSync(`${CARPETA}/medidas.json`, JSON.stringify(medidas, null, 2))
    for (const c of contextos) await c.close().catch(() => {})
    await borrarTodo(sql, DOCENTE, ids)
  }
})
