import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Browser, type Page } from '@playwright/test'
import { entrarConId, preguntasSimuladas, sqlDeStaging } from './ayudas'

/**
 * BM3 · Accesibilidad (axe) de TODAS las pantallas del docente, a 390 y a 1280 px.
 *
 * Reglas: WCAG 2.0 A y AA (`wcag2a`, `wcag2aa`). Falla con violaciones `serious` o `critical`; lo `moderate` y lo
 * `minor` se anotan (anotaciones del test y salida `[BM3-AXE]`) sin hacer fallar. Cada violación sale como una línea
 * `pantalla × ancho × regla × nodos` y al final un JSON con todo, para armar docs/accesibilidad/docente-2026-12-10.md.
 *
 * Pantallas: Hoy, Alumnos, Cursos, Materias (temarios), Tareas (Guardadas, Armar, Banco, Importar, Corregir), calendario,
 * banco y «traer», correcciones, importar, un grupo (Alumnos, Tareas, Práctica), la ficha de un alumno, revisar una
 * tarea, imprimir una tarea y un diagnóstico, el diagnóstico, cuenta y avisos, y ayuda.
 *
 * Datos ficticios con el prefijo «E2E BM3», creados y borrados por el spec con `sqlDeStaging()`: un docente de curso (plan
 * pago), su materia, su grupo, dos invitados, una tarea y un diagnóstico. IA simulada (filas escritas a mano): cero
 * llamadas reales.
 *
 *   npx playwright test e2e/bm3-accesibilidad-docente.spec.ts
 *
 * Necesita `npm run dev:staging` en http://localhost:3000 (o E2E_BASE).
 */
const PREFIJO = 'E2E BM3'
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-bm3-curso-${SUFIJO}`
const MATERIA = `${PREFIJO} Matemática ${SUFIJO}`
const CURSO = `${PREFIJO} 3.º B ${SUFIJO}`
const BASE = process.env.E2E_BASE ?? 'http://localhost:3000'
const ANCHOS = [390, 1280] as const

const GRAVES = new Set(['critical', 'serious'])
type Hallazgo = { pantalla: string; ancho: number; impacto: string; regla: string; nodos: string[] }
const hallazgos: Hallazgo[] = []

async function auditar(page: Page, pantalla: string): Promise<number> {
  const ancho = page.viewportSize()?.width ?? 0
  // LS200: en desarrollo la página puede recargarse sola (compilación en frío, refresco del router) justo mientras axe
  // la analiza: «Execution context was destroyed». Se espera a que se asiente y se mide de nuevo, hasta tres veces.
  let violations: Awaited<ReturnType<AxeBuilder['analyze']>>['violations'] = []
  for (let intento = 1; intento <= 3; intento++) {
    try {
      violations = (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa'])
          // El botón de Next en desarrollo no es parte de la app.
          .exclude('nextjs-portal')
          .analyze()
      ).violations
      break
    } catch (error) {
      const navegando = /Execution context was destroyed|navigation/i.test(String(error instanceof Error ? error.message : error))
      if (!navegando || intento === 3) throw error
      await page.waitForLoadState('load').catch(() => undefined)
      await page.waitForTimeout(1000)
    }
  }
  const detalle = (v: (typeof violations)[number]) => `${v.impact} · ${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} → ${n.html.slice(0, 120)}`).slice(0, 4).join(' | ')}`
  for (const v of violations) {
    hallazgos.push({ pantalla, ancho, impacto: String(v.impact), regla: v.id, nodos: v.nodes.map((n) => `${n.target.join(' ')} → ${n.html.slice(0, 100)}`).slice(0, 5) })
    console.log(`[BM3-AXE] ${ancho}px ${pantalla} · ${detalle(v)}`)
  }
  const leves = violations.filter((v) => !GRAVES.has(String(v.impact))).map(detalle)
  if (leves.length) test.info().annotations.push({ type: `axe leve (${ancho} ${pantalla})`, description: leves.join(' || ') })
  expect.soft(violations.filter((v) => GRAVES.has(String(v.impact))).map(detalle), `${pantalla} a ${ancho} px: violaciones serias o críticas`).toEqual([])
  return violations.length
}

/** LS121b: una línea por pantalla y ancho, para saber qué se midió y qué no. */
type LineaDelResumen = { pantalla: string; ancho: number; estado: string; noMedida: boolean }
const resumen: LineaDelResumen[] = []

// Con el servidor de desarrollo cargado (otra corrida, compilación en frío) un goto tarda más de los 60 s de
// `navigationTimeout`: cada navegación tiene su plazo propio, más largo, y una pantalla que igual no carga se anota
// como «no medida» en vez de tirar abajo el recorrido entero.
const PLAZO_DE_NAVEGACION = 120_000

function textoDelResumen() {
  return resumen.map((l) => `${l.ancho} px · ${l.pantalla}: ${l.estado}`).join('\n')
}

/** Abre `ruta` y la audita a 390 y a 1280. `preparar` deja la pantalla en el estado a auditar. */
async function enAmbosAnchos(page: Page, ruta: string, pantalla: string, preparar?: (page: Page) => Promise<void>) {
  for (const ancho of ANCHOS) {
    try {
      await page.setViewportSize({ width: ancho, height: 844 })
      await page.goto(ruta, { timeout: PLAZO_DE_NAVEGACION })
      await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
      if (preparar) await preparar(page)
      // Un fundido de entrada a mitad de camino da contraste falso.
      await page.waitForTimeout(600)
    } catch (error) {
      const motivo = String(error instanceof Error ? error.message : error).split('\n')[0].slice(0, 160)
      resumen.push({ pantalla, ancho, estado: `no medida (${motivo})`, noMedida: true })
      console.log(`[BM3-AXE] ${ancho}px ${pantalla} · no medida (${motivo})`)
      continue
    }
    const cantidad = await auditar(page, pantalla)
    resumen.push({ pantalla, ancho, estado: cantidad === 0 ? 'medida, 0 violaciones' : `medida, ${cantidad} violaciones`, noMedida: false })
  }
}

test.afterAll(() => {
  const graves = hallazgos.filter((h) => GRAVES.has(h.impacto))
  console.log(`[BM3-AXE] RESUMEN: ${hallazgos.length} violaciones (${graves.length} serias o críticas)`)
  console.log(`[BM3-AXE] JSON ${JSON.stringify(hallazgos)}`)
  console.log(`[BM3-AXE] POR PANTALLA (${resumen.length} medidas o intentadas)\n${textoDelResumen()}`)
})

test('BM3 · todas las pantallas del docente, a 390 y a 1280 px', async ({ page, browser }) => {
  test.setTimeout(1_500_000)
  const sql = await sqlDeStaging()
  const invitados: string[] = []
  const contextos: Awaited<ReturnType<Browser['newContext']>>[] = []

  try {
    await sql`
      INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
      VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Docente Prueba BM3', 'DOCENTE', true, 'curso', NOW(), NOW())
    `
    await sql`UPDATE users SET plan_nivel = 5, plan_vence_el = NOW() + INTERVAL '90 days' WHERE id = ${DOCENTE_ID}`
    await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (boton) => {
      await boton.click()
    })
    await page.goto('/')
    await entrarConId(page, DOCENTE_ID)

    // ── Datos: materia, grupo y dos alumnos invitados (por la API: no es lo que se prueba) ──
    const temas = [{ id: 't1', name: 'Fracciones equivalentes' }, { id: 't2', name: 'Suma de fracciones' }]
    const materia = await page.request.post('/api/teacher/programs', {
      data: {
        subjectName: MATERIA,
        units: [{ id: 'u1', name: 'Unidad 1: Fracciones', topics: temas }],
        pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '3er Año', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con ejemplos y práctica guiada.' },
        nivel: 'Secundario',
        grado: '3er Año',
        createdFrom: 'manual',
      },
    })
    expect(materia.ok(), await materia.text()).toBe(true)
    const programaId = ((await materia.json()) as { program: { id: number } }).program.id
    const aula = await page.request.post('/api/teacher/classrooms', { data: { teacherProgramId: programaId, name: CURSO } })
    expect(aula.ok(), await aula.text()).toBe(true)
    const { id: grupoId, join_code: codigo } = ((await aula.json()) as { classroom: { id: number; join_code: string } }).classroom

    const alumnos: string[] = []
    for (const nombre of ['Ana Prueba BM3', 'Beto Prueba BM3']) {
      const contexto = await browser.newContext({ viewport: { width: 390, height: 844 }, baseURL: BASE })
      contextos.push(contexto)
      const unido = await contexto.request.post('/api/classrooms/join', { data: { code: codigo, displayName: nombre } })
      expect(unido.ok(), `${nombre}: ${await unido.text()}`).toBe(true)
      const id = ((await (await contexto.request.get('/api/student/viewer')).json()) as { id: string }).id
      invitados.push(id)
      alumnos.push(id)
    }

    // Una tarea para el grupo y un diagnóstico (cuestionarios con preguntas escritas a mano, sin IA).
    const preguntas = preguntasSimuladas(4)
    const quiz = await page.request.post('/api/teacher/quizzes', {
      data: { teacherProgramId: programaId, title: `${PREFIJO} Tarea de fracciones ${SUFIJO}`, subjectName: MATERIA, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: preguntas.length, questions: preguntas },
    })
    expect(quiz.ok(), await quiz.text()).toBe(true)
    const quizId = ((await quiz.json()) as { quiz: { id: number } }).quiz.id
    const asignada = await page.request.post(`/api/teacher/classrooms/${grupoId}/assignments`, { data: { teacherQuizId: quizId } })
    expect(asignada.ok(), await asignada.text()).toBe(true)
    const asignacionId = ((await asignada.json()) as { assignment: { id: number } }).assignment.id
    // BM2: Ana ya hizo la tarea (5 de 10), para el diálogo de «Contarle cómo le fue» y la ficha con datos.
    await sql`
      INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id, assignment_id)
      VALUES (${alumnos[0]}, ${MATERIA}, 'practico', ARRAY['Fracciones equivalentes'], 10, 5, 5, 5, false, NOW() - INTERVAL '1 day', ${grupoId}, ${asignacionId})
    `

    const diag = await page.request.post('/api/teacher/diagnosticos', { data: { grupo: grupoId, modo: 'integral' } })
    expect(diag.ok(), await diag.text()).toBe(true)
    const { diagnosticoId } = (await diag.json()) as { diagnosticoId: number }
    const preguntasDiag = temas.flatMap((tema) => preguntasSimuladas(2).map((q, k) => ({ ...q, id: `diag-${tema.id}-${k + 1}`, topic: tema.id, topicName: tema.name, question: `${tema.name} (${k + 1}): ¿cuánto es ${k + 2} + ${k + 2}?` })))
    const [qd] = (await sql`
      INSERT INTO teacher_quizzes (
        user_id, teacher_program_id, title, subject_name, mode, status, selected_topics,
        question_count, questions, pedagogy_context, tipo, diagnostico_id, unidad_id, created_at, updated_at
      ) VALUES (
        ${DOCENTE_ID}, ${programaId}, ${`Diagnóstico integral · ${MATERIA}`}, ${MATERIA}, 'practico', 'saved',
        ${JSON.stringify(temas)}, ${preguntasDiag.length}, ${JSON.stringify(preguntasDiag)}, NULL,
        'diagnostico', ${diagnosticoId}, NULL, NOW(), NOW()
      ) RETURNING id
    `) as { id: number }[]
    const diagQuizId = Number(qd.id)
    await page.request.post(`/api/teacher/diagnosticos/${diagnosticoId}/aprobar`, { data: { quizId: diagQuizId } })

    // ── Hoy, Alumnos, Cursos, Materias, Tareas (la barra del docente) ────────
    await enAmbosAnchos(page, '/teacher', 'Hoy')
    await enAmbosAnchos(page, '/teacher', 'Hoy con «Tus primeros pasos» abierto', async (p) => {
      const boton = p.getByRole('button', { name: /Tus primeros pasos/ })
      if (await boton.isVisible({ timeout: 10_000 }).catch(() => false)) {
        if ((await boton.getAttribute('aria-expanded')) === 'false') await boton.click()
      }
    })
    await enAmbosAnchos(page, '/teacher?seccion=alumnos&vista=alumnos', 'Alumnos')
    await enAmbosAnchos(page, '/teacher?seccion=alumnos&vista=grupos', 'Cursos')
    await enAmbosAnchos(page, '/teacher?seccion=materias', 'Materias (temarios)')
    await enAmbosAnchos(page, '/teacher?seccion=tareas', 'Tareas · Guardadas')
    await enAmbosAnchos(page, '/teacher?seccion=tareas&armar=1', 'Tareas · Armar')
    await enAmbosAnchos(page, '/teacher?seccion=tareas', 'Tareas · Banco', async (p) => {
      await p.getByRole('button', { name: 'Banco' }).first().click().catch(() => {})
    })
    await enAmbosAnchos(page, '/teacher?seccion=tareas', 'Tareas · Importar preguntas (Moodle)', async (p) => {
      await p.getByRole('button', { name: /Importar preguntas/ }).first().click().catch(() => {})
    })
    await enAmbosAnchos(page, '/teacher?seccion=tareas', 'Tareas · Corregir respuestas', async (p) => {
      await p.getByRole('button', { name: /Corregir respuestas/ }).first().click().catch(() => {})
    })

    // ── Páginas propias ──────────────────────────────────────────────────────
    await enAmbosAnchos(page, '/teacher/calendario', 'Calendario')
    await enAmbosAnchos(page, '/teacher/banco', 'Banco')
    await enAmbosAnchos(page, '/teacher/banco/traer', 'Banco · traer')
    await enAmbosAnchos(page, '/teacher/importar', 'Importar')
    await enAmbosAnchos(page, '/teacher/correcciones', 'Correcciones')
    await enAmbosAnchos(page, '/teacher/diagnostico', 'Diagnóstico')
    await enAmbosAnchos(page, `/teacher/grupos/${grupoId}`, 'Un grupo · Alumnos')
    await enAmbosAnchos(page, `/teacher/grupos/${grupoId}?pestaña=tareas`, 'Un grupo · Tareas')
    await enAmbosAnchos(page, `/teacher/grupos/${grupoId}?pestaña=practica`, 'Un grupo · Práctica')
    await enAmbosAnchos(page, `/teacher/alumnos/${encodeURIComponent(alumnos[0])}`, 'Ficha de un alumno')
    await enAmbosAnchos(page, `/teacher/tareas/${quizId}/revisar`, 'Revisar una tarea')

    // ── BM2: lo que cambió en la tanda (menú «Más», «Contarle cómo le fue», cierre del informe, asistente) ──
    await enAmbosAnchos(page, '/teacher?seccion=tareas', 'Tareas · menú «Más» de la tarjeta abierto', async (p) => {
      await p.getByRole('button', { name: /^Más acciones de/ }).first().click()
      await expect(p.getByRole('menu')).toBeVisible()
    })
    await enAmbosAnchos(page, `/teacher/grupos/${grupoId}?pestaña=tareas`, 'Un grupo · Tareas · «Contarle cómo le fue»', async (p) => {
      await p.locator('li').filter({ hasText: 'Tarea de fracciones' }).getByRole('button', { name: /Ver cómo van/ }).first().click()
      await p.getByRole('button', { name: /Contarle cómo le fue/ }).first().click()
      await expect(p.getByRole('dialog')).toBeVisible()
    })
    await enAmbosAnchos(page, `/teacher/alumnos/${encodeURIComponent(alumnos[0])}`, 'Ficha · confirmar el cierre del informe', async (p) => {
      await p.getByRole('button', { name: 'Compartir informe' }).first().click()
      await p.getByRole('button', { name: 'Armar el link' }).click()
      await expect(p.locator('[data-link-del-informe]')).toBeVisible({ timeout: 20_000 })
      await p.keyboard.press('Escape')
      await expect(p.locator('[data-confirmar-cierre]')).toBeVisible()
    })
    await enAmbosAnchos(page, '/teacher?seccion=materias&crear=materia', 'Asistente de «Crear materia»')

    // ── BM3b: los menús desplegables, abiertos (un menú modal oculta la barra con foco adentro: aria-hidden-focus) ──
    // Estricto: si el botón no aparece o el menú no abre, el spec falla. `soloEnElCelular`: «Qué hacer con…» existe solo a menos de 640 px
    // (`sm:hidden` en acciones-de-cuestionario.tsx); a 1280 las acciones van sueltas, sin menú, y ahí no hay nada que abrir.
    const abrirMenu = (nombre: RegExp | string, soloEnElCelular = false) => async (p: Page) => {
      if (soloEnElCelular && (p.viewportSize()?.width ?? 0) >= 640) {
        // LS57: el salto queda a la vista en el reporte, no como un «pasó» mudo.
        test.info().annotations.push({ type: 'salteado', description: `el menú ${String(nombre)} existe solo a menos de 640 px` })
        return
      }
      const boton = p.getByRole('button', { name: nombre }).first()
      await expect(boton, `no aparece el botón del menú ${String(nombre)}`).toBeVisible({ timeout: 15_000 })
      await boton.click()
      await expect(p.getByRole('menu')).toBeVisible()
    }
    // LS11: el detalle de la materia (donde viven «Cambiar el tipo de materia» y el chip de carácter de cada unidad) y el diálogo de mandar la tarea (con «Exportar a Moodle»).
    const abrirMenuDelDetalle = (nombre: RegExp | string) => async (p: Page) => {
      await p.getByRole('button', { name: new RegExp(`^Ver el detalle de ${MATERIA}`) }).first().click()
      await expect(p.getByRole('dialog')).toBeVisible()
      const boton = p.getByRole('dialog').getByRole('button', { name: nombre }).first()
      await expect(boton, 'el menú a auditar tiene que estar en el detalle de la materia').toBeVisible({ timeout: 10_000 })
      await boton.click()
      await expect(p.getByRole('menu')).toBeVisible()
    }
    await enAmbosAnchos(page, '/teacher?seccion=materias', 'Detalle de la materia · menú «Cambiar de materia» abierto', abrirMenuDelDetalle('Cambiar de materia: elegí el tipo de materia'))
    await enAmbosAnchos(page, '/teacher?seccion=materias', 'Detalle de la materia · menú del chip de carácter abierto', abrirMenuDelDetalle(/Cambiar cómo se evalúa$/))
    await enAmbosAnchos(page, '/teacher?seccion=tareas', 'Mandar la tarea · menú «Exportar a Moodle» abierto', async (p) => {
      await p.getByRole('button', { name: /^Mandar a / }).first().click()
      await expect(p.getByRole('dialog')).toBeVisible()
      const boton = p.getByRole('dialog').getByRole('button', { name: /Exportar a Moodle/ }).first()
      await expect(boton).toBeVisible({ timeout: 10_000 })
      await boton.click()
      await expect(p.getByRole('menu')).toBeVisible()
    })
    await enAmbosAnchos(page, `/teacher/grupos/${grupoId}`, 'Un grupo · menú «Más acciones del grupo» abierto', abrirMenu(/^Más acciones del /))
    // «/teacher/diagnostico» es solo para ADMIN (redirige al docente a /teacher): no se alcanza con el docente de la prueba, y su lista de acciones es la misma que la del grupo.
    await enAmbosAnchos(page, `/teacher/grupos/${grupoId}?pestaña=diagnosticos`, 'Un grupo · Diagnósticos · menú «Qué hacer con…» abierto', abrirMenu(/^Qué hacer con/, true))

    // ── Imprimir ─────────────────────────────────────────────────────────────
    await enAmbosAnchos(page, `/teacher/tareas/${quizId}/imprimir`, 'Imprimir una tarea')
    await enAmbosAnchos(page, `/teacher/tareas/${quizId}/imprimir-una`, 'Imprimir una tarea (una por alumno)')
    await enAmbosAnchos(page, `/teacher/diagnosticos/imprimir/${diagQuizId}`, 'Imprimir un diagnóstico')

    // ── Cuenta y ayuda ───────────────────────────────────────────────────────
    await enAmbosAnchos(page, '/cuenta', 'Cuenta')
    await enAmbosAnchos(page, '/cuenta/avisos', 'Avisos de la cuenta')
    await enAmbosAnchos(page, '/ayuda', 'Ayuda')
    await enAmbosAnchos(page, '/teacher', 'Menú de la cuenta abierto', async (p) => {
      await p.getByRole('button', { name: /Abrir el menú de tu cuenta/ }).first().click()
      await expect(p.getByRole('menu')).toBeVisible()
    })
  } finally {
    for (const c of contextos) await c.close().catch(() => {})
    await sql`DELETE FROM users WHERE is_guest = true AND id IN (SELECT m.user_id FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id WHERE c.teacher_id = ${DOCENTE_ID})`.catch(() => {})
    await sql`DELETE FROM teacher_programs WHERE user_id = ${DOCENTE_ID}`.catch(() => {})
    for (const g of invitados) await sql`DELETE FROM users WHERE id = ${g}`.catch(() => {})
    await sql`DELETE FROM users WHERE id = ${DOCENTE_ID}`.catch(() => {})
  }

  // LS121b: el resumen queda en el --output (adjunto) y se imprime en afterAll; con una pantalla sin medir, el spec falla.
  await test.info().attach('resumen-bm3.txt', { body: textoDelResumen(), contentType: 'text/plain' })
  const sinMedir = resumen.filter((l) => l.noMedida)
  expect(sinMedir.map((l) => `${l.ancho} px · ${l.pantalla}: ${l.estado}`), 'pantallas que no se pudieron medir').toEqual([])
})
