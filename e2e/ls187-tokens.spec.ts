import AxeBuilder from '@axe-core/playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { entrarConId, sqlDeStaging, capturaCompleta } from './ayudas'
import { BASE, esperarHidratacion, invitadoEnElGrupo, saltearPrimeraVez } from './az-ayudas'
import { borrarTodo, crearDocente } from './ar1-ayudas'
import { carpetaDeCapturas } from './capturas'

/**
 * LS187 · Capturas de ANTES y DESPUÉS de la tanda de tokens (LS175, LS179, LS180, LS181, LS182, LS183, LS184 y LS186).
 *
 *   LS187_FASE=antes|despues npx playwright test e2e/ls187-tokens.spec.ts --workers=1 --project=escritorio --output=<carpeta>
 *
 * Las capturas van a docs/capturas/ls187/<fase>/. En cada pantalla, a 390 y a 1280, en claro y oscuro: foto, axe (WCAG 2.1 A y AA
 * + buenas prácticas) y desborde horizontal; los hallazgos quedan en <fase>/hallazgos.json (no falla por ellos).
 *
 * Pantallas: /practicar (nivel, año, materia, temas, parámetros con los tipos), el cuestionario en curso con varios tipos de
 * respuesta (una tarea por tipo, primera pregunta), los resultados, el modal de explicación, Mis materias del docente, la revisión
 * de una tarea, la ficha del alumno (diálogo de la planilla del grupo) y /admin/ai-usage (con `stg-admin-qa`, si existe).
 *
 * SIN IA: las tareas se siembran por la API del docente (sin generar) y se responden con opción múltiple (corrección sin IA);
 * `/api/explain-error` va simulado y cualquier otro pedido a IA se aborta, se anota y hace fallar el spec.
 * Datos ficticios `stg-ls187-…`, borrados al final. Necesita `npm run dev:staging` en :3000.
 */
const FASE = process.env.LS187_FASE
if (FASE !== 'antes' && FASE !== 'despues') throw new Error('LS187_FASE tiene que ser «antes» o «despues»')
const DIR = carpetaDeCapturas(`ls187/${FASE}`)
const SUFIJO = Date.now().toString(36)
const DOCENTE = `stg-ls187-docente-${SUFIJO}`
const ALUMNA = `stg-ls187-alumna-${SUFIJO}`
const ADMIN_QA = 'stg-admin-qa'
const MODOS = ['claro', 'oscuro'] as const
const ANCHOS = [390, 1280] as const
interface Hallazgo { pantalla: string; ancho: number; modo: string; prioridad: 'P1' | 'P2' | 'P3'; tipo: string; detalle: string }
const hallazgos: Hallazgo[] = []
const notas: string[] = [
  'LS175 (selector de temario de /practicar) ya estaba en loop4 cuando se sacó «antes»: en esa fase esa pantalla ya muestra el «después».',
]
const pedidosDeIa: string[] = []
const PRIORIDAD: Record<string, 'P1' | 'P2' | 'P3'> = { critical: 'P1', serious: 'P1', moderate: 'P2', minor: 'P3' }

mkdirSync(DIR, { recursive: true })

async function ponerModo(page: Page, modo: (typeof MODOS)[number]) {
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

/** Foto, axe y desborde de lo que hay en pantalla, a los dos anchos y en los dos modos. `preparar` repone el estado a cada ancho. */
async function ver(page: Page, nombre: string, preparar?: () => Promise<void>, anchos: readonly number[] = ANCHOS) {
  for (const ancho of anchos) {
    await page.setViewportSize({ width: ancho, height: ancho >= 1000 ? 800 : 844 })
    await page.waitForTimeout(300)
    if (preparar) await preparar()
    for (const modo of MODOS) {
      await ponerModo(page, modo)
      await capturaCompleta(page, `${DIR}/${nombre}-${ancho}-${modo}.png`)
      const d = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }))
      if (d.sw > d.cw + 1) hallazgos.push({ pantalla: nombre, ancho, modo, prioridad: 'P2', tipo: 'desborde horizontal', detalle: `scrollWidth ${d.sw} > ${d.cw}` })
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).exclude('nextjs-portal').analyze()
      for (const v of violations) {
        hallazgos.push({
          pantalla: nombre,
          ancho,
          modo,
          prioridad: PRIORIDAD[String(v.impact)] ?? 'P3',
          tipo: `axe ${v.impact}`,
          detalle: `${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} → ${n.html.slice(0, 100)}`).slice(0, 3).join(' | ')}`,
        })
      }
    }
  }
}

/** Nada llega a una IA de verdad: la explicación va simulada y el resto de los pedidos a IA se aborta y se anota. */
async function sinIa(page: Page) {
  await page.route(/\/api\/explain-error/, (r) => r.fulfill({ json: { explanation: 'Revisá cómo se pasa de un miembro al otro de la igualdad: lo que suma de un lado resta del otro. Probá con la primera pregunta de nuevo.' } }))
  await page.route(/\/api\/(generate-quiz|quiz\/(revancha|grade-short-answer|pista)|ayuda|ensayo)/, (r) => {
    pedidosDeIa.push(`${r.request().method()} ${new URL(r.request().url()).pathname}`)
    return r.abort('blockedbyclient')
  })
}

const base = (i: number, tipo: string) => ({ id: `ls187-${tipo}-${i}`, topic: 't1', topicName: 'Fracciones', explanation: `Explicación de la pregunta ${i}.` })
function preguntasDe(tipo: string, n = 2): Record<string, unknown>[] {
  return Array.from({ length: n }, (_, k) => {
    const i = k + 1
    const b = base(i, tipo)
    switch (tipo) {
      case 'multiple_choice':
        return { ...b, type: tipo, question: `Opción múltiple ${i}: ¿cuánto es ${i + 1} + ${i + 1}?`, options: ['Opción acertada', 'Opción errada uno', 'Opción errada dos', 'Opción errada tres'], correctAnswer: 0 }
      case 'true_false':
        return { ...b, type: tipo, question: `Verdadero o falso ${i}: la mitad de 10 es 5.`, correctAnswer: true }
      case 'numeric':
        return { ...b, type: tipo, question: `Numérica ${i}: ¿cuánto es 6 × 7?`, correctAnswer: 42 }
      case 'short_answer':
        return { ...b, type: tipo, question: `Respuesta corta ${i}: ¿cuál es la capital de Francia?`, acceptedAnswers: ['París'] }
      case 'multiple_response':
        return { ...b, type: tipo, question: `Respuesta múltiple ${i}: elegí los números pares.`, options: ['2', '3', '4', '5'], correctAnswers: [0, 2] }
      case 'matching':
        return { ...b, type: tipo, question: `Emparejar ${i}: unní cada país con su capital.`, pairs: [{ left: 'Francia', right: 'París' }, { left: 'Italia', right: 'Roma' }, { left: 'España', right: 'Madrid' }] }
      case 'ordering':
        return { ...b, type: tipo, question: `Ordenar ${i}: ordená de menor a mayor.`, items: ['1/4', '1/3', '1/2', '3/4'] }
      default:
        throw new Error(`tipo sin armar: ${tipo}`)
    }
  })
}
const TIPOS = ['multiple_choice', 'true_false', 'numeric', 'short_answer', 'multiple_response', 'matching', 'ordering'] as const
const TITULO = (tipo: string) => `E2E LS187 ${tipo} ${SUFIJO}`

test.afterAll(() => {
  writeFileSync(`${DIR}/hallazgos.json`, JSON.stringify({ fase: FASE, hallazgos, notas, pedidosDeIa }, null, 2))
  console.log(`[LS187:${FASE}] ${hallazgos.length} hallazgos (P1 ${hallazgos.filter((h) => h.prioridad === 'P1').length}, P2 ${hallazgos.filter((h) => h.prioridad === 'P2').length}, P3 ${hallazgos.filter((h) => h.prioridad === 'P3').length})`)
  for (const h of hallazgos) console.log(`[LS187:${FASE}] ${h.prioridad} ${h.pantalla} ${h.ancho} ${h.modo} · ${h.tipo} · ${h.detalle}`)
  for (const n of notas) console.log(`[LS187-NOTA] ${n}`)
})

test(`LS187 · capturas ${FASE}`, async ({ browser }) => {
  test.setTimeout(1_500_000)
  const sql = await sqlDeStaging()
  const contextos: BrowserContext[] = []
  const invitados: string[] = []
  try {
    // ── Siembra: docente de curso, materia, grupo y una tarea por tipo ─────────────────────────────────────────────
    await crearDocente(sql, { id: DOCENTE, nombre: 'Docente Prueba LS187', modalidad: 'curso', planPago: true, nivelPlan: 5 })
    await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at) VALUES (${ALUMNA}, ${`${ALUMNA}@staging.invalid`}, 'Alumna Prueba LS187', 'ALUMNO', true, 'particular', NOW(), NOW())`
    const ctxDocente = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 800 }, locale: 'es-AR' })
    contextos.push(ctxDocente)
    const docente = await ctxDocente.newPage()
    await docente.addLocatorHandler(docente.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => b.click())
    await docente.goto('/')
    await entrarConId(docente, DOCENTE)
    const temas = [{ id: 't1', name: 'Fracciones' }]
    const programa = await docente.request.post('/api/teacher/programs', {
      data: {
        subjectName: `E2E LS187 Matemática ${SUFIJO}`,
        units: [{ id: 'u1', name: 'Unidad 1: Fracciones', topics: temas }],
        pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con ejemplos y práctica guiada.' },
        nivel: 'Secundario',
        grado: '1er Año',
        createdFrom: 'manual',
      },
    })
    expect(programa.ok(), await programa.text()).toBe(true)
    const programaId = ((await programa.json()) as { program: { id: number } }).program.id
    const aula = await docente.request.post('/api/teacher/classrooms', { data: { teacherProgramId: programaId, name: `E2E LS187 1.º A ${SUFIJO}` } })
    expect(aula.ok(), await aula.text()).toBe(true)
    const { id: grupoId, join_code: codigo } = ((await aula.json()) as { classroom: { id: number; join_code: string } }).classroom
    const quizIds: Record<string, number> = {}
    for (const tipo of TIPOS) {
      const preguntas = preguntasDe(tipo, tipo === 'multiple_choice' ? 3 : 2)
      const quiz = await docente.request.post('/api/teacher/quizzes', {
        data: { teacherProgramId: programaId, title: TITULO(tipo), subjectName: `E2E LS187 Matemática ${SUFIJO}`, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: preguntas.length, questions: preguntas },
      })
      expect(quiz.ok(), `${tipo}: ${await quiz.text()}`).toBe(true)
      quizIds[tipo] = ((await quiz.json()) as { quiz: { id: number } }).quiz.id
      const asignada = await docente.request.post(`/api/teacher/classrooms/${grupoId}/assignments`, { data: { teacherQuizId: quizIds[tipo] } })
      expect(asignada.ok(), `${tipo}: ${await asignada.text()}`).toBe(true)
    }

    // ── Alumna: /practicar (selector y tipos) ─────────────────────────────────────────────────────────────────────────
    const ctxAlumna = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR' })
    contextos.push(ctxAlumna)
    const alumna = await ctxAlumna.newPage()
    alumna.on('dialog', (d) => void d.accept())
    await sinIa(alumna)
    await alumna.goto('/')
    await entrarConId(alumna, ALUMNA)
    const encabezado = (nombre: string | RegExp) => alumna.getByRole('heading', { level: 1, name: nombre })
    await alumna.goto('/practicar')
    await saltearPrimeraVez(alumna)
    await expect(encabezado('¿Qué nivel querés trabajar?')).toBeVisible({ timeout: 60_000 })
    await ver(alumna, 'practicar-1-nivel')
    await alumna.getByRole('button', { name: /Secundari/ }).first().click()
    const anio = encabezado(/^¿Qué (año|grado)\?$/)
    await expect(anio).toBeVisible({ timeout: 30_000 })
    await ver(alumna, 'practicar-2-anio')
    await alumna.getByRole('button', { name: /A[ñn]o|Grado/ }).first().click()
    await expect(encabezado('¿Qué materia?')).toBeVisible({ timeout: 30_000 })
    await ver(alumna, 'practicar-3-materia')
    await alumna.getByRole('button', { name: /^Matem[aá]tica/ }).first().click()
    await expect(encabezado('Seleccioná los temas')).toBeVisible({ timeout: 30_000 })
    await alumna.getByRole('button', { name: /^\S.*\d+\/\d+$/ }).first().click()
    await ver(alumna, 'practicar-4-temas')
    await alumna.getByRole('button', { name: /Configurar cuestionario/ }).click()
    await expect(alumna.getByRole('heading', { name: 'Parámetros del cuestionario' })).toBeVisible({ timeout: 30_000 })
    await ver(alumna, 'practicar-5-parametros-y-tipos')
    // Nunca se genera: acá termina /practicar.

    // ── Alumno invitado del grupo: una tarea por tipo (primera pregunta) ─────────────────────────────────────────────
    const inv = await invitadoEnElGrupo(browser, codigo, 'Alumno Invitado LS187')
    contextos.push(inv.contexto)
    invitados.push(inv.id)
    const ap = await inv.contexto.newPage()
    ap.on('dialog', (d) => void d.accept())
    await sinIa(ap)
    const abrirTarea = async (titulo: string) => {
      await ap.goto('/aulas')
      await saltearPrimeraVez(ap)
      await ap.getByRole('listitem').filter({ hasText: titulo }).first().getByRole('button', { name: 'Empezar tarea' }).click()
      await expect(ap.getByText(/^1\/\d+$/).first()).toBeVisible({ timeout: 60_000 })
      await ap.waitForTimeout(500)
    }
    await ap.goto('/aulas')
    await saltearPrimeraVez(ap)
    await ver(ap, 'aulas-tareas-del-grupo')
    for (const tipo of TIPOS.filter((t) => t !== 'multiple_choice')) {
      await abrirTarea(TITULO(tipo))
      await ver(ap, `cuestionario-en-curso-${tipo}`, async () => {
        await ap.getByText(/^1\/\d+$/).first().waitFor({ state: 'visible' })
      })
    }

    // ── Opción múltiple: se responde mal a propósito (corrección sin IA) → resultados y modal de explicación ─────────
    await abrirTarea(TITULO('multiple_choice'))
    await ver(ap, 'cuestionario-en-curso-multiple_choice')
    await ap.getByRole('radio').filter({ hasText: /errada uno/ }).first().click()
    await ver(ap, 'cuestionario-con-opcion-elegida', undefined, [390])
    for (let i = 1; i <= 3; i++) {
      await expect(ap.getByText(new RegExp(`^${i}/3$`)).first()).toBeVisible({ timeout: 30_000 })
      if (i > 1) await ap.getByRole('radio').filter({ hasText: /errada uno/ }).first().click()
      const verificar = ap.getByRole('button', { name: /^Verificar/ })
      if (await verificar.isVisible({ timeout: 1_500 }).catch(() => false)) {
        const corregida = ap.waitForResponse((r) => r.request().method() === 'POST' && /\/api\/student\/assignments\/[^/]+\/corregir/.test(r.url()), { timeout: 90_000 })
        await verificar.click()
        await corregida
      }
      if (i === 1) await ver(ap, 'cuestionario-respuesta-corregida', undefined, [390])
      const siguiente = ap.getByRole('button', { name: /^(Siguiente|Ver resultados|Terminar)/ }).first()
      await expect(siguiente).toBeVisible({ timeout: 15_000 })
      const guardada = i === 3 ? ap.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/api/quiz/save-result'), { timeout: 90_000 }) : null
      await siguiente.click()
      await guardada
    }
    await expect(ap.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 30_000 })
    await ver(ap, 'resultados')
    // «Incorrectas» está plegada: se abre para ver cada error y su «Explicame el error».
    const incorrectas = ap.getByRole('button', { name: /incorrectas/i }).first()
    if (await incorrectas.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await incorrectas.click()
      await ap.waitForTimeout(500)
      await ver(ap, 'resultados-con-incorrectas-abiertas')
    }
    const explicar = ap.getByRole('button', { name: /Explicame el error/ }).first()
    if (await explicar.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await explicar.scrollIntoViewIfNeeded()
      await explicar.click()
      await expect(ap.getByRole('dialog')).toBeVisible({ timeout: 15_000 })
      await ver(ap, 'modal-de-explicacion', async () => {
        await ap.getByRole('dialog').waitFor({ state: 'visible' })
        await ap.waitForTimeout(500)
      })
      await ap.keyboard.press('Escape')
    } else notas.push('Resultados: no apareció «Explicame el error».')

    // ── Docente: Mis materias, la revisión de una tarea y la ficha del alumno ─────────────────────────────────────────
    docente.on('dialog', (d) => void d.accept())
    await sinIa(docente)
    await docente.goto('/teacher?seccion=materias')
    await esperarHidratacion(docente)
    await docente.waitForTimeout(1_000)
    await ver(docente, 'docente-mis-materias')
    await docente.goto(`/teacher/tareas/${quizIds.multiple_choice}/revisar`)
    await esperarHidratacion(docente)
    await docente.waitForTimeout(1_000)
    await ver(docente, 'docente-revision-de-tarea')
    await docente.goto(`/teacher/grupos/${grupoId}`)
    await esperarHidratacion(docente)
    const alumno = docente.getByRole('button', { name: /Alumno Invitado LS187/ }).first()
    if (await alumno.isVisible({ timeout: 60_000 }).catch(() => false)) {
      await alumno.click()
      await expect(docente.getByRole('dialog')).toBeVisible({ timeout: 20_000 })
      await ver(docente, 'docente-ficha-del-alumno', async () => {
        await docente.getByRole('dialog').waitFor({ state: 'visible' })
        await expect(docente.getByText(/Cargando ficha/)).toHaveCount(0, { timeout: 60_000 })
        await docente.waitForTimeout(800)
      })
    } else notas.push('Planilla del grupo: no encontré al alumno invitado.')

    // ── Admin: /admin/ai-usage (con el admin ficticio de staging, si existe) ──────────────────────────────────────────
    const hayAdmin = ((await sql`SELECT id FROM users WHERE id = ${ADMIN_QA}`) as unknown[]).length > 0
    if (hayAdmin) {
      const ctxAdmin = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 800 }, locale: 'es-AR' })
      contextos.push(ctxAdmin)
      const admin = await ctxAdmin.newPage()
      await entrarConId(admin, ADMIN_QA)
      const r = await admin.goto('/admin/ai-usage')
      if (r?.status() === 200) {
        await admin.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
        await ver(admin, 'admin-ai-usage')
      } else notas.push(`/admin/ai-usage respondió ${r?.status()} con ${ADMIN_QA}: sin captura.`)
    } else notas.push(`No existe ${ADMIN_QA} en staging: sin captura de /admin/ai-usage.`)

    expect(pedidosDeIa, `pedidos a IA que el navegador intentó: ${pedidosDeIa.join(', ')}`).toEqual([])
  } finally {
    for (const c of contextos) await c.close().catch(() => {})
    await borrarTodo(sql, DOCENTE, invitados)
    await sql`DELETE FROM users WHERE id = ${ALUMNA}`.catch(() => {})
  }
})
