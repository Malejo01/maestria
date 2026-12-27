import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Browser, type Page } from '@playwright/test'
import { aparece, entrarConId, preguntasSimuladas, sqlDeStaging } from './ayudas'
import { esperarHidratacion } from './az-ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'

/**
 * AR2 · Accesibilidad (axe) de las rutas nuevas del loop, a 390 y a 1280 px.
 *
 * Mismas reglas y tags que `e2e/accesibilidad.spec.ts` (WCAG 2.1 A y AA + buenas
 * prácticas). Criterio de la tanda: cero violaciones `serious` o `critical`; lo
 * `moderate` y lo `minor` se anotan en el reporte (anotaciones del test y salida
 * `[AR2-AXE]`), sin hacer fallar.
 *
 * Datos ficticios con el prefijo «E2E AR2», creados y borrados por el spec con
 * `sqlDeStaging()`: un docente de curso (plan pago nivel 5), su materia, su grupo,
 * alumnos invitados, una tarea, un diagnóstico cerrado y un link de informe. La IA
 * va simulada (`page.route` o filas escritas a mano): cero llamadas reales.
 *
 *   npx playwright test e2e/ar2-accesibilidad.spec.ts
 *
 * Necesita `npm run dev:staging` en la dirección de E2E_BASE.
 */
const PREFIJO = 'E2E AR2'
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-ar2-curso-${SUFIJO}`
const PARTICULAR_ID = `stg-ar2-part-${SUFIJO}`
const MATERIA = `${PREFIJO} Matemática ${SUFIJO}`
const CURSO = `${PREFIJO} 3.º B ${SUFIJO}`
const ANCHOS = [390, 1280] as const

const GRAVES = new Set(['critical', 'serious'])
type Hallazgo = { ruta: string; ancho: number; impacto: string; regla: string; selectores: string[] }
const hallazgos: Hallazgo[] = []

async function auditar(page: Page, ruta: string) {
  const ancho = page.viewportSize()?.width ?? 0
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
    // El botón de Next en desarrollo no es parte de la app.
    .exclude('nextjs-portal')
    .analyze()
  const detalle = (v: (typeof violations)[number]) =>
    `${v.impact} · ${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} → ${n.html.slice(0, 120)}`).slice(0, 4).join(' | ')}`
  for (const v of violations) {
    hallazgos.push({ ruta, ancho, impacto: String(v.impact), regla: v.id, selectores: v.nodes.map((n) => n.target.join(' ')).slice(0, 4) })
    console.log(`[AR2-AXE] ${ancho}px ${ruta} · ${detalle(v)}`)
  }
  const leves = violations.filter((v) => !GRAVES.has(String(v.impact))).map(detalle)
  if (leves.length) test.info().annotations.push({ type: `axe leve (${ancho} ${ruta})`, description: leves.join(' || ') })
  expect.soft(
    violations.filter((v) => GRAVES.has(String(v.impact))).map(detalle),
    `${ruta} a ${ancho} px: violaciones serias o críticas`,
  ).toEqual([])
}

/** Espera a que la pantalla termine de cargar y la audita. */
async function dibujada(page: Page) {
  await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
}

/** Abre `ruta` y la audita a 390 y a 1280. `preparar` deja la pantalla en el estado a auditar (diálogo abierto, etc.). */
async function enAmbosAnchos(page: Page, ruta: string, etiqueta: string, preparar?: (page: Page) => Promise<void>) {
  for (const ancho of ANCHOS) {
    await page.setViewportSize({ width: ancho, height: 844 })
    await page.goto(ruta)
    await dibujada(page)
    if (preparar) await preparar(page)
    await auditar(page, etiqueta)
  }
}

async function crearDocenteAr2(sql: Awaited<ReturnType<typeof sqlDeStaging>>, id: string, nombre: string, modalidad: 'curso' | 'particular') {
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, 'DOCENTE', true, ${modalidad}, NOW(), NOW())
  `
  await sql`UPDATE users SET plan_nivel = 5, plan_vence_el = NOW() + INTERVAL '90 days' WHERE id = ${id}`
}

async function borrarDocente(sql: Awaited<ReturnType<typeof sqlDeStaging>>, id: string, invitados: string[] = []) {
  await sql`
    DELETE FROM users WHERE is_guest = true AND id IN (
      SELECT m.user_id FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id WHERE c.teacher_id = ${id}
    )
  `.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${id}`.catch(() => {})
  for (const g of invitados) await sql`DELETE FROM users WHERE id = ${g}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ${id}`.catch(() => {})
}

/** El aviso de «Empezar los 30 días» (si aparece) se cierra solo. */
async function cerrarAvisos(page: Page) {
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (boton) => {
    await boton.click()
  })
}

/** Un alumno invitado entra al grupo por el código; devuelve su contexto y su id. */
async function alumnoInvitado(browser: Browser, codigo: string, nombre: string) {
  const contexto = await browser.newContext({ viewport: { width: 390, height: 844 }, baseURL: BASE })
  // AZ1: la guía de la primera vez tapa los botones de «Mis tareas»: este recorrido no la prueba.
  await sinPrimeraVez(contexto)
  const unido = await contexto.request.post('/api/classrooms/join', { data: { code: codigo, displayName: nombre } })
  expect(unido.ok(), `${nombre}: ${await unido.text()}`).toBe(true)
  const id = ((await (await contexto.request.get('/api/student/viewer')).json()) as { id: string }).id
  return { contexto, id }
}

const TEMA_BIEN = 'Fracciones equivalentes'
const TEMA_FLOJO = 'Suma de fracciones'

async function responderDiagnostico(pagina: Page, numero: number, total: number) {
  await expect(pagina.getByText(new RegExp(`^${numero}/${total}$`))).toBeVisible({ timeout: 30_000 })
  const flojo = await pagina.getByText(new RegExp(`${TEMA_FLOJO} \\(\\d+\\)`)).first().isVisible().catch(() => false)
  await pagina.getByRole('radio').nth(flojo ? 1 : 0).click()
  const boton = pagina.getByRole('button', { name: /^(Siguiente|Terminar)/ }).first()
  await expect(boton).toBeEnabled({ timeout: 15_000 })
  await boton.click()
}


test.afterAll(() => {
  const graves = hallazgos.filter((h) => GRAVES.has(h.impacto))
  console.log(`[AR2-AXE] RESUMEN: ${hallazgos.length} violaciones (${graves.length} serias o críticas)`)
  console.log(`[AR2-AXE] JSON ${JSON.stringify(hallazgos)}`)
})

test('AR2 · docente de curso, informe, diagnóstico cerrado, error de ingreso y avisos', async ({ page, browser }) => {
  test.setTimeout(900_000)
  const sql = await sqlDeStaging()
  const invitados: string[] = []
  const contextos: Awaited<ReturnType<Browser['newContext']>>[] = []

  try {
    await crearDocenteAr2(sql, DOCENTE_ID, 'Docente Prueba AR2', 'curso')
    await cerrarAvisos(page)
    await page.goto('/')
    await entrarConId(page, DOCENTE_ID)

    // ── Datos: materia, grupo y alumnos (por la API: no es lo que se prueba) ───
    const materia = await page.request.post('/api/teacher/programs', {
      data: {
        subjectName: MATERIA,
        units: [{ id: 'u1', name: 'Unidad 1: Fracciones', topics: [{ id: 't1', name: TEMA_BIEN }, { id: 't2', name: TEMA_FLOJO }] }],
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

    // Los que entran: A rinde la tarea (queda «rindiendo ahora»), B rinde el diagnóstico, C y D sólo están.
    const A = await alumnoInvitado(browser, codigo, 'Ana Prueba AR2')
    const B = await alumnoInvitado(browser, codigo, 'Beto Prueba AR2')
    const C = await alumnoInvitado(browser, codigo, 'Cora Prueba AR2')
    const D = await alumnoInvitado(browser, codigo, 'Dani Prueba AR2')
    contextos.push(A.contexto, B.contexto, C.contexto, D.contexto)
    invitados.push(A.id, B.id, C.id, D.id)

    // ── Diagnóstico: preguntas escritas a mano (sin IA), aprobado, rendido por Beto y cerrado ──
    const diag = await page.request.post('/api/teacher/diagnosticos', { data: { grupo: grupoId, modo: 'integral' } })
    expect(diag.ok(), await diag.text()).toBe(true)
    const { diagnosticoId } = (await diag.json()) as { diagnosticoId: number }
    const temas = [{ id: 't1', name: TEMA_BIEN }, { id: 't2', name: TEMA_FLOJO }]
    const preguntasDiag = temas.flatMap((tema) =>
      preguntasSimuladas(2).map((q, k) => ({
        ...q,
        id: `diag-${tema.id}-${k + 1}`,
        topic: tema.id,
        topicName: tema.name,
        question: `${tema.name} (${k + 1}): ¿cuánto es ${k + 2} + ${k + 2}?`,
      })),
    )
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
    const aprobado = await page.request.post(`/api/teacher/diagnosticos/${diagnosticoId}/aprobar`, { data: { quizId: Number(qd.id) } })
    expect(aprobado.ok(), await aprobado.text()).toBe(true)

    const pB = await B.contexto.newPage()
    await pB.goto('/aulas')
    await esperarHidratacion(pB)
    await pB.getByRole('button', { name: /^Empezar el diagnóstico/ }).first().click()
    await pB.getByRole('button', { name: /^Empezar$/ }).click({ timeout: 5_000 }).catch(() => undefined)
    for (let i = 1; i <= preguntasDiag.length; i++) await responderDiagnostico(pB, i, preguntasDiag.length)
    await expect(pB.getByText('Listo, gracias')).toBeVisible({ timeout: 60_000 })
    const cerrado = await page.request.post(`/api/teacher/diagnosticos/${diagnosticoId}/cerrar`)
    expect(cerrado.ok(), await cerrado.text()).toBe(true)

    // ── Una tarea para el grupo; Ana la deja a medias (alimenta «En vivo») ────
    const preguntasTarea = preguntasSimuladas(4)
    const quiz = await page.request.post('/api/teacher/quizzes', {
      data: {
        teacherProgramId: programaId,
        title: `${PREFIJO} Tarea de fracciones ${SUFIJO}`,
        subjectName: MATERIA,
        mode: 'practico',
        status: 'saved',
        selectedTopics: temas,
        questionCount: preguntasTarea.length,
        questions: preguntasTarea,
      },
    })
    expect(quiz.ok(), await quiz.text()).toBe(true)
    const quizId = ((await quiz.json()) as { quiz: { id: number } }).quiz.id
    const asignada = await page.request.post(`/api/teacher/classrooms/${grupoId}/assignments`, { data: { teacherQuizId: quizId } })
    expect(asignada.ok(), await asignada.text()).toBe(true)

    const pA = await A.contexto.newPage()
    await pA.goto('/aulas')
    await esperarHidratacion(pA)
    await pA.getByRole('listitem').filter({ hasText: MATERIA }).getByRole('button', { name: 'Empezar tarea' }).first().click()
    await expect(pA.getByText(/^1\/4$/)).toBeVisible({ timeout: 30_000 })
    const primeraDeAna = preguntasTarea[0].id
    await pA.getByRole('radio').first().click()
    await pA.getByRole('button', { name: /^Verificar/ }).click()
    // El latido que manda la app al abrir la pregunta 2: se guarda para repetirlo, porque solo lo manda al abrir y al responder.
    const latidoDeAna = pA.waitForRequest((r) => r.url().endsWith('/api/student/en-vivo') && r.postDataJSON().evento === 'abre' && r.postDataJSON().questionId !== primeraDeAna)
    await pA.getByRole('button', { name: /^Siguiente/ }).click()
    await expect(pA.getByText(/^2\/4$/)).toBeVisible({ timeout: 30_000 })
    const latido = (await latidoDeAna).postDataJSON() as Record<string, unknown>

    // El link del informe a la familia de Beto.
    const informe = await page.request.post(`/api/teacher/alumnos/${encodeURIComponent(B.id)}/informes`, {
      data: { proximosPasos: 'Repasar la suma de fracciones.\nLeer 15 minutos por día.' },
    })
    expect(informe.ok(), await informe.text()).toBe(true)
    const rutaInforme = new URL(((await informe.json()) as { link: string }).link).pathname

    // ── DOCENTE ──────────────────────────────────────────────────────────────
    // Hoy: accesos grandes y «Tus primeros pasos» (plegado y desplegado).
    await enAmbosAnchos(page, '/teacher', '/teacher (Hoy, primeros pasos plegado)')
    await enAmbosAnchos(page, '/teacher', '/teacher (Hoy, primeros pasos desplegado)', async (p) => {
      const boton = p.getByRole('button', { name: /Tus primeros pasos/ })
      if (await aparece(boton, 15_000)) {
        if ((await boton.getAttribute('aria-expanded')) === 'false') await boton.click()
      }
    })
    await enAmbosAnchos(page, '/teacher?seccion=alumnos&vista=alumnos', '/teacher?seccion=alumnos&vista=alumnos (filtros y buscador)')
    await enAmbosAnchos(page, '/teacher?seccion=alumnos&vista=grupos', '/teacher?seccion=alumnos&vista=grupos (cursos)')
    await enAmbosAnchos(page, '/teacher/calendario', '/teacher/calendario')
    await enAmbosAnchos(page, '/teacher/banco', '/teacher/banco')

    // La página del grupo: Alumnos (planilla), Tareas con «En vivo» abierto, Práctica.
    await enAmbosAnchos(page, `/teacher/grupos/${grupoId}`, 'grupo · Alumnos (planilla)')
    await enAmbosAnchos(page, `/teacher/grupos/${grupoId}?pestaña=tareas`, 'grupo · Tareas con «En vivo» abierto', async (p) => {
      const rindiendo = p.getByRole('button', { name: /rindiendo ahora/ }).first()
      // «Rindiendo ahora» vence a los 5 minutos del último latido (lib/en-vivo.ts) y la app no manda otro mientras la pregunta
      // sigue abierta: a esta altura del recorrido pueden haber pasado. Se repite el de la pregunta abierta, como al reabrirla.
      const [antes] = (await sql`SELECT EXTRACT(EPOCH FROM NOW() - MAX(actualizada_el))::int AS segundos FROM progreso_en_vivo WHERE user_id = ${A.id}`) as { segundos: number | null }[]
      console.log(`[AR2] el último latido de Ana tiene ${antes.segundos} s`)
      const renovado = await A.contexto.request.post('/api/student/en-vivo', { data: latido })
      expect(renovado.ok(), await renovado.text()).toBe(true)
      await p.reload()
      await expect(rindiendo).toBeVisible({ timeout: 20_000 })
      await rindiendo.click()
      await expect(p.locator('[data-en-vivo]')).toBeVisible({ timeout: 30_000 })
    })
    await enAmbosAnchos(page, `/teacher/grupos/${grupoId}?pestaña=practica`, 'grupo · Práctica')

    // El diálogo «Importar una lista», abierto con una lista pegada.
    await enAmbosAnchos(page, `/teacher/grupos/${grupoId}`, 'grupo · diálogo «Importar una lista»', async (p) => {
      await p.getByRole('button', { name: 'Importar una lista' }).first().click()
      const dialogo = p.getByRole('dialog')
      await expect(dialogo).toBeVisible()
      await dialogo.getByRole('textbox', { name: 'Pegá la lista' }).fill('Eva Prueba AR2\nFede Prueba AR2\nGina Prueba AR2')
      await expect(dialogo.getByText('Se crean 3 alumnos.')).toBeVisible({ timeout: 30_000 })
      await p.waitForTimeout(800) // que termine la animación de apertura: a mitad de camino el contraste da falso
    })

    // La ficha de un alumno y la tarea impresa.
    await enAmbosAnchos(page, `/teacher/alumnos/${encodeURIComponent(B.id)}`, 'ficha de un alumno')
    await enAmbosAnchos(page, `/teacher/tareas/${quizId}/imprimir-una`, '/teacher/tareas/<id>/imprimir-una')

    // /ayuda con «¿Cómo hago…?» (la respuesta de la IA, simulada) y el menú de la cuenta.
    await page.route('**/api/ayuda/como-hago', (ruta) =>
      ruta.fulfill({ json: { respuesta: 'Abrí la pestaña Tareas del grupo y tocá «Mandar tarea».', accion: null, articulo: { slug: 'armar-una-tarea', titulo: 'Armar una tarea' }, sabe: true } }),
    )
    await enAmbosAnchos(page, '/ayuda', '/ayuda con «¿Cómo hago…?» (con respuesta)', async (p) => {
      await p.getByRole('textbox', { name: 'Tu pregunta' }).fill('cómo mando una tarea')
      await p.getByRole('button', { name: 'Preguntar' }).click()
      await expect(p.locator('[data-respuesta]')).toBeVisible({ timeout: 30_000 })
      await p.waitForTimeout(800) // idem: la respuesta aparece con un fundido
    })
    await enAmbosAnchos(page, '/cuenta/avisos', '/cuenta/avisos')

    // ── PÚBLICO Y ALUMNO ─────────────────────────────────────────────────────
    const familia = await browser.newContext({ baseURL: BASE })
    contextos.push(familia)
    const pf = await familia.newPage()
    await enAmbosAnchos(pf, rutaInforme, '/informe/<token> (informe a la familia)')
    const pe = await familia.newPage()
    await enAmbosAnchos(pe, '/sign-in?rol=docente&error=OAuthAccountNotLinked', '/sign-in?rol=docente&error=OAuthAccountNotLinked')

    // /aulas de Beto con el diagnóstico cerrado: «Cómo te fue».
    await enAmbosAnchos(pB, '/aulas', '/aulas con el diagnóstico cerrado («Cómo te fue»)', async (p) => {
      await expect(p.locator('[data-resultado-diagnostico]')).toBeVisible({ timeout: 60_000 })
      // La tarjeta entra con un fundido de 0,25 s (framer-motion): con opacidad parcial axe mide mal el contraste de las etiquetas. Se audita ya opaca.
      await expect(p.locator('[data-resultado-diagnostico]')).toHaveCSS('opacity', '1', { timeout: 10_000 })
    })
  } finally {
    for (const c of contextos) await c.close().catch(() => {})
    await borrarDocente(sql, DOCENTE_ID, invitados)
  }
})

test('AR2 · docente particular sin materias: Hoy y Alumnos vacíos', async ({ page }) => {
  test.setTimeout(240_000)
  const sql = await sqlDeStaging()
  try {
    await crearDocenteAr2(sql, PARTICULAR_ID, 'Docente Prueba AR2 Particular', 'particular')
    await cerrarAvisos(page)
    await page.goto('/')
    await entrarConId(page, PARTICULAR_ID)
    await enAmbosAnchos(page, '/teacher', 'particular /teacher (vacío)')
    await enAmbosAnchos(page, '/teacher?seccion=alumnos&vista=alumnos', 'particular /teacher?seccion=alumnos (vacío)')
    await enAmbosAnchos(page, '/teacher/calendario', 'particular /teacher/calendario (vacío)')
    await enAmbosAnchos(page, '/teacher/banco', 'particular /teacher/banco (vacío)')
  } finally {
    await borrarDocente(sql, PARTICULAR_ID)
  }
})


/**
 * El menú de la cuenta abierto. BUG DE LA APP confirmado (AR2, dos corridas, 390 y 1280 px):
 * `aria-hidden-focus` (serious): con el `DropdownMenu` modal de `components/caparazon/menu-usuario.tsx`
 * Radix marca con `aria-hidden` el resto de la barra (`a[aria-label="MaestrIA, ir al inicio"]`, el `nav`
 * «Principal», el botón de modo oscuro, el de «Avisos», el enlace «Saltar al contenido») pero esos
 * elementos siguen siendo enfocables. Cuando el lead lo arregle, este test pasa y hay que sacar el
 * `test.fail`. Lo demás de la pantalla no tiene violaciones serias (el `color-contrast` de las notas del
 * menú sólo aparece mientras corre la animación de apertura: por eso se espera a que termine).
 */
test('AR2 · el menú de la cuenta abierto', async ({ page }) => {
  // AR2: arreglado con `modal={false}` en el menú de la cuenta; el test tiene que pasar.
  test.setTimeout(240_000)
  const sql = await sqlDeStaging()
  const id = `stg-ar2-menu-${SUFIJO}`
  try {
    await crearDocenteAr2(sql, id, 'Docente Prueba AR2 Menú', 'curso')
    await cerrarAvisos(page)
    await page.goto('/')
    await entrarConId(page, id)
    await enAmbosAnchos(page, '/teacher', 'menú de la cuenta abierto', async (p) => {
      await p.getByRole('button', { name: /Abrir el menú de tu cuenta/ }).first().click()
      await expect(p.getByRole('menu')).toBeVisible()
      await p.waitForTimeout(800)
    })
  } finally {
    await borrarDocente(sql, id)
  }
})
