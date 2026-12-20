import AxeBuilder from '@axe-core/playwright'
import { existsSync } from 'node:fs'
import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente } from './ar1-ayudas'

/**
 * AZ5 · Ayudas de los e2e de la experiencia del alumno (primera vez y progreso por tema).
 * Datos ficticios con el prefijo «E2E AZ»: un docente nuevo por spec, su materia, su grupo y una tarea
 * de 20 preguntas con tres temas, de modo que el alumno que la hace queda «bien» en uno, «regular» en
 * otro y «a reforzar» en el tercero (umbrales de lib/alumnos-docente.ts: 8 respuestas para «bien»,
 * 5 para opinar, 70 % de aciertos). Todo se borra al final. La IA va simulada: USD 0.
 *
 * Necesita `npm run dev:staging` (http://localhost:3000, o E2E_BASE) y `.env.staging.local`.
 */
export const PREFIJO = 'E2E AZ'
export const BASE = process.env.E2E_BASE ?? 'http://localhost:3000'
// Igual que `sqlDeStaging` (e2e/ayudas.ts): en un worktree el archivo está en la carpeta principal.
export const HAY_STAGING = ['.env.staging.local', '../../../.env.staging.local'].some((a) => existsSync(a))
export const MOTIVO_SIN_STAGING = 'Hace falta `npm run dev:staging` y `.env.staging.local` (base de staging)'

export const TEMAS = { bien: 'Fracciones equivalentes', regular: 'Suma de fracciones', flojo: 'Resta de fracciones' } as const
/** Cuántas preguntas tiene cada tema y cuántas acierta el alumno de prueba. */
const PREGUNTAS = { bien: { total: 8, aciertos: 8 }, regular: { total: 6, aciertos: 6 }, flojo: { total: 6, aciertos: 0 } } as const
export const TOTAL_DE_PREGUNTAS = PREGUNTAS.bien.total + PREGUNTAS.regular.total + PREGUNTAS.flojo.total

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

/** Las 20 preguntas de la tarea: el enunciado empieza con el tema; la correcta es siempre «acertada». */
function preguntasDeLaTarea() {
  const salida: Record<string, unknown>[] = []
  const ids = { bien: 't1', regular: 't2', flojo: 't3' } as const
  for (const clave of ['bien', 'regular', 'flojo'] as const) {
    for (let k = 1; k <= PREGUNTAS[clave].total; k++) {
      salida.push({
        id: `az-${clave}-${k}`,
        type: 'multiple_choice',
        topic: ids[clave],
        topicName: TEMAS[clave],
        question: `${TEMAS[clave]} (${k}): ¿cuál es la respuesta?`,
        options: ['Opción acertada', 'Opción errada uno', 'Opción errada dos', 'Opción errada tres'],
        correctAnswer: 0,
        explanation: 'Es la acertada.',
      })
    }
  }
  return salida
}

export interface Grupo {
  docenteId: string
  codigo: string
  grupoId: number
  materia: string
  /** El contexto del docente (con su sesión): sirve para crear más cosas por la API. */
  docente: BrowserContext
}

/** Docente, materia con tres temas, grupo y una tarea de 20 preguntas ya mandada. */
export async function crearGrupoConTarea(browser: Browser, sql: Sql, sufijo: string): Promise<Grupo> {
  const docenteId = `stg-az-docente-${sufijo}`
  const materia = `${PREFIJO} Matemática ${sufijo}`
  await crearDocente(sql, { id: docenteId, nombre: 'Docente Prueba AZ', modalidad: 'curso', planPago: true, nivelPlan: 3 })
  const docente = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 800 } })
  const page = await docente.newPage()
  await page.goto('/')
  await entrarConId(page, docenteId)

  const temas = [
    { id: 't1', name: TEMAS.bien },
    { id: 't2', name: TEMAS.regular },
    { id: 't3', name: TEMAS.flojo },
  ]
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
  const aula = await page.request.post('/api/teacher/classrooms', { data: { teacherProgramId: programaId, name: `${PREFIJO} 1.º A ${sufijo}` } })
  expect(aula.ok(), await aula.text()).toBe(true)
  const { id: grupoId, join_code: codigo } = ((await aula.json()) as { classroom: { id: number; join_code: string } }).classroom

  const preguntas = preguntasDeLaTarea()
  const quiz = await page.request.post('/api/teacher/quizzes', {
    data: { teacherProgramId: programaId, title: `${PREFIJO} Tarea de fracciones ${sufijo}`, subjectName: materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: preguntas.length, questions: preguntas },
  })
  expect(quiz.ok(), await quiz.text()).toBe(true)
  const quizId = ((await quiz.json()) as { quiz: { id: number } }).quiz.id
  const asignada = await page.request.post(`/api/teacher/classrooms/${grupoId}/assignments`, { data: { teacherQuizId: quizId } })
  expect(asignada.ok(), await asignada.text()).toBe(true)
  await page.close()
  return { docenteId, codigo, grupoId, materia, docente }
}

/** Un invitado entra al grupo por el código (como el link, sin abrir pantallas) y devuelve su contexto y su id. */
export async function invitadoEnElGrupo(browser: Browser, codigo: string, nombre: string) {
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 } })
  const unido = await contexto.request.post('/api/classrooms/join', { data: { code: codigo, displayName: nombre } })
  expect(unido.ok(), `${nombre}: ${await unido.text()}`).toBe(true)
  const id = ((await (await contexto.request.get('/api/student/viewer')).json()) as { id: string }).id
  return { contexto, id }
}

/** Una alumna con cuenta (rol ALUMNO ya elegido), con sesión en un contexto nuevo; entra al grupo si se pasa el código. */
export async function alumnaConCuenta(browser: Browser, sql: Sql, sufijo: string, nombre: string, codigo?: string) {
  const id = `stg-az-alumna-${nombre.toLowerCase().replace(/\W+/g, '')}-${sufijo}`
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${id}, ${`${id}@staging.invalid`}, ${`${nombre} Prueba AZ`}, 'ALUMNO', true, NOW(), NOW())
  `
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 } })
  const page = await contexto.newPage()
  await page.goto('/')
  await entrarConId(page, id)
  if (codigo) {
    const unida = await page.request.post('/api/classrooms/join', { data: { code: codigo } })
    expect(unida.ok(), await unida.text()).toBe(true)
  }
  await page.close()
  return { contexto, id }
}

/** Hace la tarea completa por la pantalla: acierta en «bien» y «regular», y se equivoca en «a reforzar». */
export async function hacerLaTarea(pagina: Page, materia: string) {
  await pagina.goto('/aulas')
  await saltearPrimeraVez(pagina)
  await pagina.getByRole('listitem').filter({ hasText: materia }).first().getByRole('button', { name: 'Empezar tarea' }).click()
  for (let i = 1; i <= TOTAL_DE_PREGUNTAS; i++) {
    await expect(pagina.getByText(new RegExp(`^${i}/${TOTAL_DE_PREGUNTAS}$`))).toBeVisible({ timeout: 30_000 })
    const delFlojo = await pagina.getByText(new RegExp(`${TEMAS.flojo} \\(\\d+\\)`)).first().isVisible().catch(() => false)
    await pagina.getByRole('radio').filter({ hasText: delFlojo ? /errada uno/ : /acertada/ }).first().click()
    // LS117: se espera la respuesta del servidor, no un plazo. Con el dev server ocupado el pedido tarda lo que tarde y el texto aparece recién después.
    const verificar = pagina.getByRole('button', { name: /^Verificar/ })
    if (await verificar.isVisible({ timeout: 1_500 }).catch(() => false)) {
      // «Verificar» corrige en el servidor (POST …/corregir); con la respuesta, «Siguiente» ya se pinta enseguida.
      const corregida = pagina.waitForResponse((r) => r.request().method() === 'POST' && /\/api\/student\/assignments\/[^/]+\/corregir/.test(r.url()), { timeout: 90_000 })
      await verificar.click()
      await corregida
    }
    const siguiente = pagina.getByRole('button', { name: /^(Siguiente|Ver resultados|Terminar)/ }).first()
    await expect(siguiente).toBeVisible({ timeout: 15_000 })
    // Al cerrar la última, el resultado se manda con POST /api/quiz/save-result: se registra antes de apretar para no perderlo.
    const guardada =
      i === TOTAL_DE_PREGUNTAS
        ? pagina.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/api/quiz/save-result'), { timeout: 90_000 })
        : null
    await siguiente.click()
    await guardada
  }
  // Con la respuesta del servidor ya recibida, «Guardado» sólo espera el repintado (y un reintento, si el primer envío fue un 5xx).
  await expect(pagina.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 30_000 })
}

/** Cierra los tres pasos de la primera vez si aparecen (para los specs que no los prueban). */
export async function saltearPrimeraVez(pagina: Page) {
  await pagina.waitForLoadState('networkidle').catch(() => {})
  const dialogo = pagina.getByRole('dialog')
  const saltear = dialogo.getByRole('button', { name: 'Saltear' })
  if (await saltear.isVisible({ timeout: 8_000 }).catch(() => false)) {
    await saltear.click()
    await expect(dialogo).toHaveCount(0)
  }
}

const GRAVES = new Set(['critical', 'serious'])

/** axe (WCAG 2.1 A y AA y buenas prácticas): cero violaciones serias o críticas; las leves quedan como anotación. */
export async function sinViolacionesGraves(page: Page, etiqueta: string, incluir?: string) {
  const ancho = page.viewportSize()?.width ?? 0
  let constructor = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).exclude('nextjs-portal')
  if (incluir) constructor = constructor.include(incluir)
  const { violations } = await constructor.analyze()
  const detalle = (v: (typeof violations)[number]) => `${v.impact} · ${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} → ${n.html.slice(0, 120)}`).slice(0, 4).join(' | ')}`
  expect(violations.filter((v) => GRAVES.has(String(v.impact))).map(detalle), `${etiqueta} a ${ancho} px: violaciones serias o críticas`).toEqual([])
}

/** Borra todo lo que creó el spec (el docente con sus materias y grupos, los invitados y las alumnas con cuenta). */
export async function limpiar(sql: Sql, docenteId: string, ids: string[], contextos: BrowserContext[]) {
  for (const c of contextos) await c.close().catch(() => {})
  await borrarTodo(sql, docenteId, ids)
}

/**
 * LS66 · Espera a que la página recién abierta esté hidratada antes de tocar algo. El HTML del servidor ya dibuja los
 * botones, pero un click antes de que React hidrate se pierde (con el servidor de desarrollo compilando, pasa).
 * No hay una señal de hidratación confiable en el caparazón, así que se espera a que la red quede quieta; con un tope
 * corto (5 s) y sin fallar: si no llega, se sigue y el click lo decide.
 */
export async function esperarHidratacion(pagina: Page) {
  await pagina.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
}

/**
 * CD3 · Deja a la vista el formulario de «Nueva materia» en /autodidacta. Quien ya tiene materias ve antes el botón
 * «Agregar otra materia» (`data-agregar-otra`) y el formulario se abre al tocarlo; quien no tiene ninguna lo ve directo.
 * No es un reintento: se espera a que aparezca una de las dos cosas y, solo si es el botón, se abre una vez.
 */
export async function abrirNuevaMateria(pagina: Page) {
  const formulario = pagina.locator('form[aria-labelledby="nueva-materia"]')
  const agregarOtra = pagina.locator('[data-agregar-otra]')
  await expect(formulario.or(agregarOtra)).toBeVisible({ timeout: 30_000 })
  if (await agregarOtra.isVisible()) {
    await esperarHidratacion(pagina)
    await agregarOtra.click()
  }
  await expect(formulario).toBeVisible()
  return formulario
}
