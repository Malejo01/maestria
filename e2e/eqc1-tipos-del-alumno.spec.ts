/**
 * EQC1.0-C · Una tarea con todos los tipos de pregunta, respondida por el alumno.
 *
 * Dos recorridos, partidos en tres grupos de tipos (seis casos; cada uno arma su tarea y se puede correr solo):
 *   - una alumna con cuenta, a 390x844, CON EL DEDO, responde todo bien;
 *   - un invitado, a 1280x800, CON SOLO TECLADO, responde todo mal.
 * Cada estado (antes / verificada) se mide y se captura a los dos anchos.
 *
 * Los problemas de la app se anotan y el caso falla al final con la lista entera (no se corta en el primero).
 * Sin IA: la explicación del error y la corrección que necesitaría IA van simuladas con `page.route`.
 * Datos `eqc-c-` en staging; el afterAll borra por id lo que creó.
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqc1-tipos-del-alumno.spec.ts
 */
import AxeBuilder from '@axe-core/playwright'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { VENTANA_DE_EXPLICACION } from '../lib/textos'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

const RAW = process.env.EQC_CAPTURAS ?? carpetaDeCapturas('eqc/tipos')
const ANCHOS = { 390: { width: 390, height: 844 }, 1280: { width: 1280, height: 800 } } as const
type Sql = Awaited<ReturnType<typeof sqlDeStaging>>
type Modo = 'bien' | 'mal'
type Entrada = 'dedo' | 'teclado'

const LARGO =
  'En una huerta escolar de la zona sur, los chicos de primer año anotaron durante seis semanas cuánto creció cada planta de lechuga según la cantidad de horas de sol que recibía cada cantero, cuánta agua se le puso por la mañana y si tenía o no una cobertura de hojas secas sobre la tierra. Al final compararon los tres canteros y vieron que uno había crecido mucho más que los otros dos aun con menos riego. Teniendo en cuenta todo lo anterior, ¿cuál de estas explicaciones es la más razonable para lo que observaron?'

/** Las 13 preguntas: los 12 tipos (la corta dos veces: una se corrige sin IA, la otra la necesitaría). */
function preguntas(suf: string) {
  const base = (n: number, tema: string) => ({ id: `eqc-c-q${String(n).padStart(2, '0')}-${suf}`, topic: 't1', topicName: tema, explanation: `Explicación de la pregunta ${n}.` })
  return [
    {
      ...base(1, 'Ambiente'),
      type: 'multiple_choice',
      question: LARGO,
      options: [
        'La cobertura de hojas secas conservó la humedad de la tierra, así que ese cantero perdió menos agua por evaporación aunque se lo regó menos que a los otros dos',
        'Las plantas de lechuga crecen más cuanto menos agua reciben, sin importar las horas de sol, el tipo de suelo ni lo que haya sobre la tierra del cantero',
        'El crecimiento depende únicamente del día de la semana en que se sembró cada cantero y no tiene relación con nada de lo que anotaron los chicos',
        'Los otros dos canteros recibieron exactamente $\\frac{3}{4}$ de las semillas y por eso cada planta creció la mitad',
      ],
      correctAnswer: 0,
    },
    { ...base(2, 'Fracciones'), type: 'true_false', question: '¿Es verdadero o falso que $\\frac{1}{2} + \\frac{1}{3} = \\frac{2}{5}$?', correctAnswer: false },
    { ...base(3, 'Fracciones'), type: 'numeric', question: 'Escribí como número decimal: $\\frac{7}{2}$', correctAnswer: 3.5 },
    { ...base(4, 'Seres vivos'), type: 'short_answer', question: '¿Cómo se llama el proceso por el que las plantas fabrican su alimento con la luz?', acceptedAnswers: ['fotosíntesis'] },
    {
      ...base(5, 'Seres vivos'),
      type: 'multiple_response',
      question: 'Marcá lo que una planta necesita para fabricar su alimento.',
      options: ['Luz del sol, que aporta la energía del proceso y entra sobre todo por las hojas', 'Agua, que sube desde las raíces por el tallo', 'Plástico molido mezclado con la tierra del cantero', 'Dióxido de carbono del aire'],
      correctAnswers: [0, 1, 3],
    },
    {
      ...base(6, 'Autores'),
      type: 'matching',
      question: 'Uní cada parte de la planta con lo que hace.',
      pairs: [
        { left: 'Raíz', right: 'Absorbe el agua y las sales minerales del suelo' },
        { left: 'Tallo', right: 'Sostiene la planta y transporta la savia' },
        { left: 'Hoja', right: 'Capta la luz y hace la fotosíntesis' },
      ],
      distractors: ['Guarda el polen'],
    },
    { ...base(7, 'Historia'), type: 'ordering', question: 'Ordená las etapas de la más antigua a la más reciente.', items: ['Paleolítico', 'Neolítico', 'Edad de los metales', 'Edad Antigua'] },
    { ...base(8, 'Mercado'), type: 'gapselect', question: 'Completá el texto sobre la demanda.', text: 'Si sube el [[1]], baja la [[2]] demandada y la curva de [[3]] tiene pendiente negativa.', choices: ['precio', 'cantidad', 'demanda', 'oferta'] },
    { ...base(9, 'Ciclo del agua'), type: 'ddwtos', question: 'Poné cada palabra en su hueco.', text: 'El agua se [[1]] con el calor, se [[2]] en las nubes y [[3]] en forma de lluvia.', choices: ['evapora', 'condensa', 'precipita', 'congela'] },
    { ...base(10, 'Cultura'), type: 'missing_word', question: 'Elegí la palabra que falta.', text: 'Juzgar otras culturas con los valores propios se llama [[1]].', options: ['etnocentrismo', 'relativismo', 'evolucionismo'], correctAnswer: 0 },
    {
      ...base(11, 'Precios'),
      type: 'calculated',
      question: 'Un bien cuesta 255 pesos y sube un 10 %. ¿Cuánto cuesta ahora?',
      plantilla: 'Un bien cuesta {p} pesos y sube un {x} %. ¿Cuánto cuesta ahora?',
      formula: '{p} * (1 + {x} / 100)',
      variables: [{ name: 'p', min: 100, max: 500, decimals: 0 }, { name: 'x', min: 5, max: 20, decimals: 0 }],
      valores: { p: 255, x: 10 },
      correctAnswer: 280.5,
      tolerance: 0,
    },
    { ...base(12, 'Ambiente'), type: 'essay', question: 'Explicá con tus palabras por qué conviene cubrir la tierra de una huerta con hojas secas.', rubrica: [{ criterio: 'Menciona la humedad' }, { criterio: 'Menciona la evaporación' }, { criterio: 'Da un ejemplo propio' }] },
    { ...base(13, 'Seres vivos'), type: 'short_answer', question: 'Nombrá el pigmento verde de las hojas.', acceptedAnswers: ['clorofila'] },
  ] as Record<string, unknown>[] & { id: string; type: string }[]
}

/** Textos que la devolución tiene que mostrar cuando se respondió MAL (lo correcto, legible). */
const CORRECTO_EN_PANTALLA: Record<number, string[]> = {
  1: ['La cobertura de hojas secas conservó la humedad'],
  2: ['Falso'],
  3: ['3,5'],
  4: ['fotosíntesis'],
  5: ['Luz del sol', 'Dióxido de carbono'],
  6: ['Correcta: Absorbe el agua', 'Correcta: Sostiene la planta'],
  7: ['En el lugar 1 iba: Paleolítico'],
  8: ['Correctas, en orden: precio · cantidad · demanda'],
  9: ['Correctas, en orden: evapora · condensa · precipita'],
  10: ['etnocentrismo'],
  11: ['280,5'],
  12: ['En corrección'],
  13: ['Sin calificar', 'No cuenta como error'],
}

interface Corrida {
  suf: string
  docenteId: string
  alumnoId: string | null
  programaId: number | null
  quizId: number | null
  grupoId: number | null
  codigo: string
  materia: string
  asignacionId: number | null
  /** Los números (de `preguntas`) que lleva la tarea de este caso. */
  grupo: number[]
  contextos: BrowserContext[]
}

const GRUPOS = [
  { nombre: 'opciones y respuestas escritas', numeros: [1, 2, 3, 4, 5] },
  { nombre: 'emparejar, ordenar y huecos', numeros: [6, 7, 8, 9] },
  { nombre: 'palabra que falta, calculada, ensayo y sin IA', numeros: [10, 11, 12, 13] },
]

/** Las preguntas de la tarea del caso, con su número de siempre. */
function delCaso(c: Corrida) {
  return (preguntas(c.suf) as Record<string, unknown>[]).map((q, i) => ({ q, n: i + 1 })).filter(({ n }) => c.grupo.includes(n))
}

/** Sin calificar: el ensayo siempre; la corta que necesitaría IA (13), solo si se responde mal. */
const sinCalificar = (n: number, modo: Modo) => n === 12 || (modo === 'mal' && n === 13)

const anotaciones: string[] = []
function anotar(tipo: string, ancho: number | string, texto: string) {
  anotaciones.push(`[${tipo} · ${ancho}] ${texto}`)
}

function registrar(clave: string, dato: unknown) {
  mkdirSync(RAW, { recursive: true })
  appendFileSync(`${RAW}/observaciones.jsonl`, `${JSON.stringify({ clave, dato })}\n`)
}

async function armarTarea(context: BrowserContext, sql: Sql, c: Corrida) {
  await crearDocente(sql, { id: c.docenteId, nombre: 'eqc-c Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 3 })
  const page = await context.newPage()
  await page.goto('/')
  await entrarConId(page, c.docenteId)
  const temas = [{ id: 't1', name: 'Huerta' }]
  const programa = await page.request.post('/api/teacher/programs', {
    data: {
      subjectName: c.materia,
      units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
      pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
      nivel: 'Secundario',
      grado: '1er Año',
      createdFrom: 'manual',
    },
    timeout: 90_000,
  })
  expect(programa.ok(), await programa.text()).toBe(true)
  c.programaId = ((await programa.json()) as { program: { id: number } }).program.id
  const aula = await page.request.post('/api/teacher/classrooms', { data: { teacherProgramId: c.programaId, name: `eqc-c Grupo ${c.suf}` }, timeout: 90_000 })
  expect(aula.ok(), await aula.text()).toBe(true)
  const { id, join_code } = ((await aula.json()) as { classroom: { id: number; join_code: string } }).classroom
  c.grupoId = id
  c.codigo = join_code
  const lista = delCaso(c).map(({ q }) => q)
  const quiz = await page.request.post('/api/teacher/quizzes', {
    data: { teacherProgramId: c.programaId, title: `eqc-c Tarea de todos los tipos ${c.suf}`, subjectName: c.materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: lista.length, questions: lista },
    timeout: 90_000,
  })
  expect(quiz.ok(), await quiz.text()).toBe(true)
  c.quizId = ((await quiz.json()) as { quiz: { id: number } }).quiz.id
  // Un solo intento: así «Mi progreso» muestra la clave (con intentos por delante la esconde, a propósito).
  const asignada = await page.request.post(`/api/teacher/classrooms/${c.grupoId}/assignments`, { data: { teacherQuizId: c.quizId, maxAttempts: 1 }, timeout: 90_000 })
  expect(asignada.ok(), await asignada.text()).toBe(true)
  const filas = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${c.grupoId} AND teacher_quiz_id = ${c.quizId}`) as { id: number }[]
  c.asignacionId = filas[0].id
  await page.close()
}

async function borrar(sql: Sql, c: Corrida) {
  for (const contexto of c.contextos) await contexto.close().catch(() => {})
  registrar('ids', { docenteId: c.docenteId, alumnoId: c.alumnoId, programaId: c.programaId, quizId: c.quizId, grupoId: c.grupoId, asignacionId: c.asignacionId })
  if (c.alumnoId) await sql`DELETE FROM student_misconceptions WHERE user_id = ${c.alumnoId}`
  if (c.alumnoId) await sql`DELETE FROM quiz_attempts WHERE user_id = ${c.alumnoId}`
  if (c.programaId) await sql`DELETE FROM teacher_programs WHERE id = ${c.programaId} AND user_id = ${c.docenteId}`
  if (c.alumnoId) await sql`DELETE FROM users WHERE id = ${c.alumnoId}`
  await sql`DELETE FROM users WHERE id = ${c.docenteId}`
}

// ─── Mediciones ──────────────────────────────────────────────────────────────

const CUESTIONARIO = '[role="dialog"]:has([data-quiz-header])'

async function objetivosChicos(page: Page): Promise<string[]> {
  return page.evaluate((raiz) => {
    const salida: string[] = []
    const caja = document.querySelector(raiz)
    if (!caja) return ['no encontré el cuestionario']
    for (const el of caja.querySelectorAll<HTMLElement>('button, select, input, textarea, a[href], [role="radio"], [role="checkbox"]')) {
      const r = el.getBoundingClientRect()
      if (r.width <= 1 || r.height <= 1) continue
      if (r.width < 43.5 || r.height < 43.5) salida.push(`${el.tagName.toLowerCase()} «${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}» ${Math.round(r.width)}x${Math.round(r.height)}`)
    }
    return salida
  }, CUESTIONARIO)
}

async function desbordes(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const salida: string[] = []
    const ancho = document.documentElement.clientWidth
    if (document.documentElement.scrollWidth > ancho + 1) salida.push(`la página desplaza a lo ancho: ${document.documentElement.scrollWidth} > ${ancho}`)
    const recortado = (el: Element) => {
      for (let p = el.parentElement; p; p = p.parentElement) {
        const o = getComputedStyle(p).overflowX
        if (o === 'auto' || o === 'scroll' || o === 'hidden') return p.getBoundingClientRect().right <= ancho + 1
      }
      return false
    }
    for (const el of document.querySelectorAll<HTMLElement>('[role="dialog"] *, #contenido *')) {
      const r = el.getBoundingClientRect()
      if (r.width <= 1 || r.height <= 1 || el.closest('.katex-mathml, .sr-only, [aria-hidden="true"], canvas')) continue
      if ((r.right > ancho + 1 || r.left < -1) && !recortado(el)) {
        salida.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)} «${(el.textContent ?? '').trim().slice(0, 40)}» de ${Math.round(r.left)} a ${Math.round(r.right)}`)
      }
    }
    // Fórmulas o textos que quedan cortados dentro de una caja que desplaza.
    for (const el of document.querySelectorAll<HTMLElement>('[role="dialog"] main *')) {
      const o = getComputedStyle(el).overflowX
      if ((o === 'auto' || o === 'hidden') && el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 2 && !el.closest('.katex-mathml, .sr-only, [role="progressbar"]')) {
        salida.push(`contenido cortado (overflow ${o}) «${(el.textContent ?? '').trim().slice(0, 40)}» ${el.scrollWidth} > ${el.clientWidth}`)
      }
    }
    return salida.slice(0, 6)
  })
}

/** La opción elegida que no entra en la lista tiene que leerse entera debajo, en `[data-elegida]` (EQC1.8). */
async function listasCortadas(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const salida: string[] = []
    const lienzo = document.createElement('canvas').getContext('2d')!
    for (const s of document.querySelectorAll<HTMLSelectElement>('[role="dialog"] main select')) {
      if (!s.value) continue
      const texto = (s.selectedOptions[0]?.textContent ?? '').trim()
      const estilo = getComputedStyle(s)
      lienzo.font = `${estilo.fontWeight} ${estilo.fontSize} ${estilo.fontFamily}`
      const libre = s.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight) - 16
      if (lienzo.measureText(texto).width <= libre) continue
      const entero = s.closest('li')?.querySelector<HTMLElement>('[data-elegida]')
      if (!entero) salida.push(`«${texto}» no entra en la lista y no se muestra entera debajo`)
      else {
        const r = entero.getBoundingClientRect()
        if (entero.innerText.trim() !== texto) salida.push(`debajo de la lista dice «${entero.innerText.trim()}» y la elegida es «${texto}»`)
        else if (r.height <= 1 || r.left < 0 || r.right > document.documentElement.clientWidth + 1 || entero.scrollWidth > entero.clientWidth + 1) salida.push(`«${texto}» debajo de la lista no se lee completa`)
      }
    }
    return salida
  })
}

async function axeGraves(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).exclude('nextjs-portal').analyze()
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `axe ${v.impact} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')} → ${v.nodes[0]?.html.slice(0, 140)}`)
}

/** Dónde quedó el foco, en pocas palabras, y si se ve. */
async function foco(page: Page): Promise<{ donde: string; enBody: boolean; seVe: boolean }> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    if (!el || el === document.body || el === document.documentElement) return { donde: 'body', enBody: true, seVe: false }
    const e = getComputedStyle(el)
    const anillo = (e.outlineStyle !== 'none' && parseFloat(e.outlineWidth) > 0) || e.boxShadow !== 'none'
    return { donde: `${el.tagName.toLowerCase()} «${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}»`, enBody: false, seVe: anillo }
  })
}

/** Captura el cuestionario (o la pantalla) entero a los dos anchos, y de paso mide desbordes, listas cortadas y axe en cada uno. */
async function capturarYMedir(page: Page, tipo: string, nombre: string, propio: 390 | 1280) {
  for (const ancho of [390, 1280] as const) {
    await page.setViewportSize(ANCHOS[ancho])
    await page.waitForTimeout(350) // el reacomodo al ancho
    for (const d of await desbordes(page)) anotar(tipo, ancho, `${nombre}: desborde: ${d}`)
    for (const d of await listasCortadas(page)) anotar(tipo, ancho, `${nombre}: ${d}`)
    for (const v of await axeGraves(page)) anotar(tipo, ancho, `${nombre}: ${v}`)
    const alto = await page.evaluate(() => {
      // En el cuestionario, lo que mide la pregunta; en resultados y Mi progreso, el <main> entero.
      const contenido = document.querySelector('[data-quiz-header]') ? document.querySelector('[role="dialog"] main > div') : (document.querySelector('[role="dialog"] main') ?? document.querySelector('main'))
      const barra = document.querySelector('[data-quiz-action-bar]')
      const arriba = document.querySelector('[data-quiz-header]')
      return Math.ceil((contenido?.getBoundingClientRect().height ?? 600) + (barra?.getBoundingClientRect().height ?? 80) + (arriba?.getBoundingClientRect().height ?? 0) + 80)
    })
    await page.setViewportSize({ width: ancho, height: Math.min(3600, Math.max(560, alto)) })
    await page.evaluate(() => document.querySelectorAll('[role="dialog"], [role="dialog"] main').forEach((el) => el.scrollTo(0, 0)))
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(250)
    await page.screenshot({ path: `${RAW}/${nombre}-${ancho}.png` })
  }
  await page.setViewportSize(ANCHOS[propio])
  await page.waitForTimeout(200)
}

// ─── Responder ───────────────────────────────────────────────────────────────

async function tabHasta(page: Page, destino: Locator, tipo: string, que: string): Promise<boolean> {
  for (let i = 0; i < 60; i++) {
    if (await destino.evaluate((el) => el === document.activeElement).catch(() => false)) return true
    await page.keyboard.press('Tab')
  }
  anotar(tipo, 1280, `teclado: con Tab no se llega a ${que}`)
  await destino.focus()
  return false
}

async function activar(page: Page, entrada: Entrada, destino: Locator, tipo: string, que: string, tecla: 'Enter' | 'Space' = 'Enter') {
  if (entrada === 'dedo') return destino.tap()
  await tabHasta(page, destino, tipo, que)
  const f = await foco(page)
  if (!f.seVe) anotar(tipo, 1280, `teclado: el foco no se ve en ${que}`)
  await page.keyboard.press(tecla)
}

async function elegirRadio(page: Page, entrada: Entrada, indice: number, tipo: string) {
  const radios = page.locator(`${CUESTIONARIO} main [role="radio"]`)
  if (entrada === 'dedo') return radios.nth(indice).tap()
  await tabHasta(page, radios.first(), tipo, 'las opciones')
  for (let i = 0; i < indice; i++) await page.keyboard.press('ArrowDown')
  await expect.soft(radios.nth(indice), `${tipo}: la flecha abajo llega a la opción`).toBeFocused()
  if (!(await foco(page)).seVe) anotar(tipo, 1280, 'teclado: el foco no se ve en la opción')
  await page.keyboard.press('Space')
  await expect.soft(radios.nth(indice), `${tipo}: la opción queda marcada con Espacio`).toHaveAttribute('aria-checked', 'true')
}

async function elegirEnLista(page: Page, entrada: Entrada, lista: Locator, texto: string, tipo: string) {
  if (entrada === 'dedo') {
    await lista.tap()
    await lista.selectOption({ label: texto })
    return
  }
  await tabHasta(page, lista, tipo, 'la lista')
  const elegido = () => lista.evaluate((el) => (el as HTMLSelectElement).selectedOptions[0]?.textContent ?? '')
  for (let i = 0; i < 10 && (await elegido()) !== texto; i++) await page.keyboard.press('ArrowDown')
  for (let i = 0; i < 10 && (await elegido()) !== texto; i++) await page.keyboard.press('ArrowUp')
  if ((await elegido()) !== texto) {
    anotar(tipo, 1280, `teclado: con las flechas no se pudo elegir «${texto}» en la lista`)
    await lista.selectOption({ label: texto })
  }
}

async function escribir(page: Page, entrada: Entrada, campo: Locator, texto: string, tipo: string) {
  if (entrada === 'dedo') await campo.tap()
  else await tabHasta(page, campo, tipo, 'el campo')
  await page.keyboard.type(texto)
}

/** Ordena la lista: el orden correcto y, si es «mal», con los dos primeros cambiados. */
async function ordenar(page: Page, entrada: Entrada, items: string[], modo: Modo, tipo: string) {
  const main = page.locator(`${CUESTIONARIO} main`)
  const lugarDe = async (texto: string) => (await main.locator('[data-elemento-orden]').allInnerTexts()).findIndex((t) => t.includes(texto))
  const meta = modo === 'bien' ? items : [items[1], items[0], ...items.slice(2)]
  for (let p = 0; p < meta.length; p++) {
    for (let vuelta = 0; vuelta < 6 && (await lugarDe(meta[p])) > p; vuelta++) {
      await activar(page, entrada, main.getByRole('button', { name: `Subir: ${meta[p]}` }), tipo, `«Subir: ${meta[p]}»`)
      await page.waitForTimeout(300) // la animación del reordenamiento
      if (entrada === 'teclado' && (await foco(page)).enBody) anotar(tipo, 1280, 'teclado: después de mover, el foco se pierde')
    }
  }
}

async function responder(page: Page, n: number, q: Record<string, unknown>, modo: Modo, entrada: Entrada) {
  const tipo = `q${String(n).padStart(2, '0')} ${q.type}`
  const ancho = entrada === 'dedo' ? 390 : 1280
  const main = page.locator(`${CUESTIONARIO} main`)
  const verificar = page.getByRole('dialog').locator('[data-quiz-action-bar]').getByRole('button', { name: /^Verificar/ })
  const deshabilitado = async (cuando: string) => {
    if (await verificar.isEnabled()) anotar(tipo, ancho, `«Verificar» está habilitado ${cuando}`)
  }
  if (q.type !== 'ordering') await deshabilitado('sin haber respondido')
  const bien = modo === 'bien'
  switch (q.type) {
    case 'multiple_choice':
      await elegirRadio(page, entrada, bien ? 0 : 1, tipo)
      break
    case 'true_false':
      await elegirRadio(page, entrada, bien ? 1 : 0, tipo)
      break
    case 'missing_word':
      await elegirRadio(page, entrada, bien ? 0 : 1, tipo)
      break
    case 'numeric':
      await escribir(page, entrada, main.locator('input[type="text"]'), bien ? '3,5' : '2.5', tipo)
      break
    case 'calculated':
      await escribir(page, entrada, main.locator('input[type="text"]'), bien ? '280.5' : '250,75', tipo)
      break
    case 'short_answer':
      await escribir(page, entrada, main.locator('textarea'), n === 4 ? (bien ? 'fotosíntesis' : 'fotosíntesis, respiración, digestión') : bien ? 'clorofila' : 'melanina', tipo)
      break
    case 'essay':
      await escribir(page, entrada, main.locator('textarea'), bien ? 'Las hojas secas tapan la tierra, así el sol evapora menos agua y queda humedad. En mi casa lo usamos con las macetas.' : 'no sé', tipo)
      break
    case 'multiple_response': {
      const casillas = main.getByRole('checkbox')
      // «Mal» a medias: una correcta y la que sobra.
      for (const i of bien ? [0, 1, 3] : [0, 2]) {
        await activar(page, entrada, casillas.nth(i), tipo, `la casilla ${i + 1}`, 'Space')
        await expect.soft(casillas.nth(i), `${tipo}: la casilla queda marcada`).toHaveAttribute('aria-checked', 'true')
      }
      break
    }
    case 'matching': {
      const pares = q.pairs as { left: string; right: string }[]
      const derechas = bien ? pares.map((p) => p.right) : [pares[1].right, 'Guarda el polen', pares[2].right]
      for (let i = 0; i < pares.length; i++) {
        await elegirEnLista(page, entrada, main.getByRole('combobox', { name: `Pareja de: ${pares[i].left}` }), derechas[i], tipo)
        if (i < pares.length - 1) await deshabilitado(`con ${i + 1} de ${pares.length} parejas`)
      }
      break
    }
    case 'ordering':
      await ordenar(page, entrada, q.items as string[], modo, tipo)
      break
    case 'gapselect': {
      const palabras = bien ? ['precio', 'cantidad', 'demanda'] : ['precio', 'oferta', 'demanda']
      for (let i = 0; i < 3; i++) {
        await elegirEnLista(page, entrada, main.getByRole('combobox', { name: `Hueco ${i + 1}` }), palabras[i], tipo)
        if (i < 2) await deshabilitado(`con ${i + 1} de 3 huecos`)
      }
      break
    }
    case 'ddwtos': {
      const palabras = bien ? ['evapora', 'condensa', 'precipita'] : ['evapora', 'precipita', 'condensa']
      for (let i = 0; i < 3; i++) {
        await activar(page, entrada, main.getByRole('button', { name: palabras[i], exact: true }), tipo, `la palabra «${palabras[i]}»`)
        await activar(page, entrada, main.getByRole('button', { name: `Hueco ${i + 1}: vacío` }), tipo, `el hueco ${i + 1}`)
        if (i < 2) await deshabilitado(`con ${i + 1} de 3 huecos`)
      }
      break
    }
  }
  await expect.soft(verificar, `${tipo}: «Verificar» se habilita con la respuesta completa`).toBeEnabled()
}

/** Recorre las 13 preguntas de la tarea ya abierta. */
async function hacerLaTarea(page: Page, c: Corrida, modo: Modo, entrada: Entrada) {
  const lista = delCaso(c)
  const propio = entrada === 'dedo' ? 390 : 1280
  const actor = modo === 'bien' ? 'bien' : 'mal'
  for (let i = 0; i < lista.length; i++) {
    const { n, q } = lista[i]
    const enPantalla = i + 1
    const tipo = `q${String(n).padStart(2, '0')} ${q.type}`
    await test.step(tipo, async () => {
      const bar = page.getByRole('dialog').locator('[data-quiz-action-bar]')
      await expect(page.locator(CUESTIONARIO).getByText(`${enPantalla}/${lista.length}`, { exact: true })).toBeVisible({ timeout: 60_000 })
      await page.waitForTimeout(500) // la entrada de la pantalla
      const alAbrir = await foco(page)
      registrar(`${actor} ${tipo} foco al abrir`, alAbrir)
      if (i > 0 && alAbrir.enBody) anotar(tipo, propio, 'al pasar a esta pregunta el foco queda en <body>')
      for (const o of await objetivosChicos(page)) anotar(tipo, propio, `antes: objetivo menor de 44 px: ${o}`)
      // EQC1.6: en el cuestionario no hay botón flotante de reportar.
      if (await page.locator('[data-recorrido="reportar"]').count()) anotar(tipo, propio, 'hay un botón flotante de reportar en el cuestionario') // fuera de #contenido: el flotante cuelga de app-guards
      registrar(`${actor} ${tipo} texto antes`, (await page.locator(`${CUESTIONARIO} main`).innerText()).slice(0, 900))
      await capturarYMedir(page, tipo, `${String(n).padStart(2, '0')}-${q.type}-antes`, propio)
      // El foco vuelve a la pregunta para que el recorrido con teclado empiece donde empieza el alumno.
      if (entrada === 'teclado') await page.locator(`${CUESTIONARIO} main`).focus()

      await responder(page, n, q, modo, entrada)
      for (const o of await objetivosChicos(page)) anotar(tipo, propio, `respondida: objetivo menor de 44 px: ${o}`)
      await activar(page, entrada, bar.getByRole('button', { name: /^Verificar/ }), tipo, '«Verificar»')

      const siguiente = bar.getByRole('button', { name: /^(Siguiente|Ver resultados)$/ })
      await expect(siguiente).toBeVisible({ timeout: 60_000 })
      await page.waitForTimeout(900) // el desplazamiento hacia la devolución
      const trasVerificar = await foco(page)
      registrar(`${actor} ${tipo} foco tras verificar`, trasVerificar)
      if (trasVerificar.enBody) anotar(tipo, propio, 'después de «Verificar» el foco queda en <body>')
      else if (entrada === 'teclado' && !/Siguiente|Ver resultados/.test(trasVerificar.donde)) anotar(tipo, propio, `después de «Verificar» el foco queda en ${trasVerificar.donde}, no en «Siguiente»`)
      const texto = await page.locator(`${CUESTIONARIO} main`).innerText()
      registrar(`${actor} ${tipo} devolución`, texto.slice(0, 1600))
      if (modo === 'mal' && q.type === 'calculated' && /561/.test(texto)) anotar(tipo, propio, 'la correcta de 280,5 pesos se escribe como «561/2» junto al campo y como «280,5» en el resumen')
      if (modo === 'mal') {
        for (const t of CORRECTO_EN_PANTALLA[n]) {
          if (!texto.toLocaleLowerCase('es').includes(t.toLocaleLowerCase('es'))) anotar(tipo, propio, `la devolución no dice «${t}»`)
        }
      } else {
        const esperado = n === 12 ? 'En corrección' : 'Correcto'
        if (!texto.includes(esperado)) anotar(tipo, propio, `respondida bien y la devolución no dice «${esperado}»`)
        if (/Respuesta incorrecta/.test(texto)) anotar(tipo, propio, 'respondida bien y dice «Respuesta incorrecta»')
      }
      if (await page.getByRole('button', { name: /revancha/i }).count()) anotar(tipo, propio, 'ofrece «Revancha» en una tarea con nota')
      for (const o of await objetivosChicos(page)) anotar(tipo, propio, `verificada: objetivo menor de 44 px: ${o}`)
      await capturarYMedir(page, tipo, `${String(n).padStart(2, '0')}-${q.type}-${actor}`, propio)
      if (modo === 'mal' && q.type === 'multiple_response') {
        await activar(page, entrada, bar.getByRole('button', { name: 'Explicar con IA' }), tipo, '«Explicar con IA»')
        const modal = page.getByRole('dialog').filter({ hasText: 'Explicación simulada' })
        await expect.soft(modal, `${tipo}: la explicación simulada se abre`).toBeVisible({ timeout: 30_000 })
        await page.keyboard.press('Escape')
        await expect.soft(modal).toHaveCount(0)
        // El diálogo devuelve el foco un instante después de salir del DOM: se espera hasta 2 s; si se pierde de verdad, se anota igual.
        await page.waitForFunction(() => document.activeElement !== null && document.activeElement !== document.body, undefined, { timeout: 2_000 }).catch(() => undefined)
        const f = await foco(page)
        registrar('mal foco al cerrar la explicación del cuestionario', f)
        if (f.enBody) anotar(tipo, propio, 'al cerrar «Explicar con IA» el foco queda en <body>')
      }

      if (entrada === 'dedo') await siguiente.tap()
      else {
        await tabHasta(page, siguiente, tipo, '«Siguiente»')
        await page.keyboard.press('Enter')
      }
      // Un solo avance por toque: ni salta una pregunta ni se queda.
      if (enPantalla < lista.length) await expect(page.locator(CUESTIONARIO).getByText(`${enPantalla + 1}/${lista.length}`, { exact: true })).toBeVisible({ timeout: 30_000 })
    })
  }
}

async function empezar(page: Page, c: Corrida, entrada: Entrada) {
  await page.goto('/aulas', { timeout: 120_000 })
  const boton = page.getByRole('listitem').filter({ hasText: c.materia }).first().getByRole('button', { name: 'Empezar tarea' })
  await expect(boton).toBeVisible({ timeout: 90_000 })
  await page.waitForLoadState('networkidle').catch(() => {})
  if (entrada === 'dedo') await boton.tap()
  else {
    await boton.focus()
    await page.keyboard.press('Enter')
  }
  await expect(page.locator(CUESTIONARIO)).toBeVisible({ timeout: 90_000 })
}

/** Las rutas que necesitarían IA, simuladas. */
async function simularIA(page: Page, c: Corrida, explicaciones: Record<string, unknown>[]) {
  await page.route('**/api/explain-error', async (ruta) => {
    explicaciones.push(ruta.request().postDataJSON() as Record<string, unknown>)
    await ruta.fulfill({ json: { explanation: 'Explicación simulada: mirá la respuesta correcta y compará con la tuya.' } })
  })
  // La segunda corta, mal respondida, necesitaría IA: se simula que no contesta.
  await page.route('**/api/student/assignments/*/corregir', async (ruta) => {
    const pedido = ruta.request().postDataJSON() as { questionId: string; seleccion: { value: unknown } }
    if (pedido.questionId === `eqc-c-q13-${c.suf}` && pedido.seleccion.value !== 'clorofila') await ruta.fulfill({ status: 503, json: { error: 'La IA no está disponible (simulado).' } })
    else await ruta.continue()
  })
}

function vigilarConsola(page: Page, actor: string) {
  page.on('console', (m) => {
    const t = m.text()
    if (m.type() === 'error' || /hydrat|did not match/i.test(t)) {
      // El 503 simulado de la q13 lo anota el navegador: es del spec, no de la app.
      if (/status of 503/.test(t)) return
      anotar(`consola ${actor}`, page.viewportSize()?.width ?? 0, `${m.type()}: ${t.slice(0, 300)} ${m.location().url ?? ''}`)
    } else if (m.type() === 'warning') registrar(`${actor} aviso de consola`, t.slice(0, 200))
  })
  page.on('pageerror', (e) => anotar(`consola ${actor}`, page.viewportSize()?.width ?? 0, `error de página: ${e.message.slice(0, 300)}`))
}

interface Fila {
  question_id: string
  question_type: string
  is_correct: boolean | null
  answer_payload: Record<string, unknown> | null
  selected_answer: number | null
  correct_answer: number | null
}

async function enLaBase(sql: Sql, userId: string) {
  await expect.poll(async () => ((await sql`SELECT id FROM quiz_attempts WHERE user_id = ${userId}`) as unknown[]).length, { timeout: 60_000 }).toBe(1)
  const [intento] = (await sql`SELECT id, total_questions, correct_answers, incorrect_answers, ungraded_answers, score, passed FROM quiz_attempts WHERE user_id = ${userId}`) as Record<string, unknown>[]
  const filas = (await sql`SELECT question_id, question_type, is_correct, answer_payload, selected_answer, correct_answer FROM quiz_answers WHERE quiz_attempt_id = ${intento.id as number} ORDER BY question_id`) as Fila[]
  return { intento, filas }
}

/** Resultados: las dos listas, con lo que respondió y lo correcto por tipo, y la explicación simulada. */
async function revisarResultados(page: Page, c: Corrida, modo: Modo, propio: 390 | 1280, explicaciones: Record<string, unknown>[]) {
  const actor = `${modo}-${c.grupo[0]}`
  await expect(page.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 60_000 })
  await page.waitForTimeout(800)
  const cabecera = await page.locator('main').last().innerText()
  registrar(`${actor} resultados`, cabecera.slice(0, 900))
  const f = await foco(page)
  registrar(`${actor} foco en resultados`, f)
  if (f.enBody) anotar('resultados', propio, 'al llegar a los resultados el foco queda en <body>')
  if (await page.getByRole('button', { name: /revancha/i }).count()) anotar('resultados', propio, 'ofrece «Revancha» en una tarea con nota')
  // EQC1.6: sin botón flotante, y con nota sin insignia arriba del título.
  if (await page.locator('[data-recorrido="reportar"]').count()) anotar('resultados', propio, 'hay un botón flotante de reportar en los resultados') // fuera de #contenido: el flotante cuelga de app-guards
  const arribaDelTitulo = await page.getByRole('dialog').locator('header h1').first().evaluate((h) => h.previousElementSibling?.textContent?.trim() ?? '')
  if (arribaDelTitulo) anotar('resultados', propio, `hay una insignia arriba del título: «${arribaDelTitulo}»`)
  await capturarYMedir(page, `resultados ${actor}`, `resultados-${actor}`, propio)

  const boton = page.getByRole('button', { name: modo === 'bien' ? /Correctas[\s\S]*Ver/ : /Incorrectas[\s\S]*Ver/ }).filter({ hasText: modo === 'bien' ? /^(?![\s\S]*Incorrectas)/ : /Incorrectas/ })
  if (propio === 390) await boton.tap()
  else {
    await tabHasta(page, boton, 'resultados', 'la tarjeta de la lista')
    await page.keyboard.press('Enter')
  }
  await expect(boton).toHaveAttribute('aria-expanded', 'true')
  await page.waitForTimeout(800)
  const lista = await page.locator('main').last().innerText()
  registrar(`${actor} lista de resultados`, lista)
  await capturarYMedir(page, `resultados ${actor}`, `resultados-${actor}-lista`, propio)

  // Cada tipo está en la lista que le toca, con lo correcto en texto.
  for (const { q, n } of delCaso(c)) {
    if (sinCalificar(n, modo)) continue
    const enunciado = String(q.question).split('$')[0].slice(0, 30)
    const tipo = `q${String(n).padStart(2, '0')} ${q.type}`
    if (!lista.includes(enunciado)) anotar(tipo, propio, `resultados: no está en la lista de ${modo === 'bien' ? 'correctas' : 'incorrectas'}`)
  }

  if (modo === 'mal') {
    const botones = page.getByRole('button', { name: 'Explicame el error' })
    const cuantos = await botones.count()
    registrar('mal botones de explicar', cuantos)
    for (let i = 0; i < cuantos; i++) {
      // Al pedirla, el botón se va de la tarjeta: siempre se toma el primero que queda.
      const b = botones.first()
      await b.focus()
      await page.keyboard.press('Enter')
      // La capa del cuestionario también es un diálogo: la ventana se busca por su nombre.
      const modal = page.getByRole('dialog', { name: VENTANA_DE_EXPLICACION.titulo })
      await expect(modal.getByText(/Explicación simulada/).first()).toBeVisible({ timeout: 30_000 })
      if (i === 0) {
        await page.waitForTimeout(800) // la entrada de la ventana: a medio aparecer, axe mide mal el contraste
        for (const v of await axeGraves(page)) anotar('explicación', propio, v)
        await page.screenshot({ path: `${RAW}/explicacion-${actor}-${propio}.png` })
      }
      await page.keyboard.press('Escape')
      await expect(modal).toHaveCount(0)
      const despues = await foco(page)
      if (despues.enBody) anotar('explicación', propio, `al cerrar la explicación ${i + 1} el foco queda en <body>`)
    }
    for (const e of explicaciones) registrar('pedido de explicación', { tipo: e.questionType, respondio: e.selectedText, correcta: e.correctText })
  }
}

async function revisarDetalle(page: Page, c: Corrida, modo: Modo, propio: 390 | 1280) {
  const items = page.locator('ol[role="list"] > li').filter({ has: page.locator('p') })
  await expect(page.getByText(/^1\. /).first()).toBeVisible({ timeout: 60_000 })
  // KaTeX se carga aparte: hasta que dibuja, la fórmula queda cruda e invisible (`aria-busy`).
  await expect(items.locator('[aria-busy="true"]')).toHaveCount(0)
  const textos = await items.allInnerTexts()
  // LaTeX sin dibujar: se mira lo que queda fuera de las fórmulas de KaTeX.
  const fueraDeFormulas = await items.evaluateAll((els) => els.map((el) => {
    const copia = el.cloneNode(true) as HTMLElement
    copia.querySelectorAll('.katex').forEach((k) => k.remove())
    return copia.textContent ?? ''
  }))
  registrar(`${modo} mi progreso detalle`, textos)
  registrar(`${modo} mi progreso fila`, await contenido(page).locator('[data-intento]').first().innerText())
  await capturarYMedir(page, `mi progreso ${modo}`, `progreso-${modo}-${c.grupo[0]}`, propio)
  for (const { q, n } of delCaso(c)) {
    const tipo = `q${String(n).padStart(2, '0')} ${q.type}`
    const enunciado = String(q.question).split('$')[0].slice(0, 30)
    const item = textos.find((t) => t.includes(enunciado))
    if (!item) {
      anotar(tipo, propio, 'Mi progreso: la pregunta no está en el detalle')
      continue
    }
    if (modo === 'mal' && ![4, 12, 13].includes(n) && !item.includes('Correcta:')) anotar(tipo, propio, `Mi progreso: no muestra cuál era la correcta: ${item.slice(0, 200)}`)
    if (/\[\[|\\frac|undefined|NaN|\[object/.test(fueraDeFormulas[textos.indexOf(item)])) anotar(tipo, propio, `Mi progreso: texto crudo: ${item.slice(0, 240)}`)
  }
}

// ─── Los casos ───────────────────────────────────────────────────────────────

test.describe('EQC1.0-C · todos los tipos, respondidos por el alumno', () => {
  let c: Corrida
  let sql: Sql

  test.beforeEach(async () => {
    anotaciones.length = 0
    mkdirSync(RAW, { recursive: true })
    sql = await sqlDeStaging()
    const suf = Date.now().toString(36)
    c = { suf, docenteId: `eqc-c-docente-${suf}`, alumnoId: null, programaId: null, quizId: null, grupoId: null, codigo: '', materia: `eqc-c Huerta ${suf}`, asignacionId: null, grupo: [], contextos: [] }
  })

  async function armar(browser: Browser, numeros: number[]) {
    c.grupo = numeros
    const docente = await browser.newContext({ baseURL: BASE })
    c.contextos.push(docente)
    await armarTarea(docente, sql, c)
    await docente.close() // un contexto a la vez
  }

  test.afterEach(async () => {
    writeFileSync(`${RAW}/anotaciones-${c.suf}.txt`, anotaciones.join('\n'))
    await borrar(sql, c)
  })

  for (const { nombre, numeros } of GRUPOS) {
    test(`alumna con cuenta · 390 · con el dedo · todo bien · ${nombre}`, async ({ browser }) => {
      test.setTimeout(900_000)
      await armar(browser, numeros)
      const id = `eqc-c-alumna-${c.suf}`
      c.alumnoId = id
      await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, 'eqc-c Alumna Prueba', 'ALUMNO', true, NOW(), NOW())`
      const contexto = await browser.newContext({ baseURL: BASE, viewport: ANCHOS[390], hasTouch: true, isMobile: true, locale: 'es-AR' })
      c.contextos.push(contexto)
      await sinPrimeraVez(contexto)
      const page = await contexto.newPage()
      const explicaciones: Record<string, unknown>[] = []
      await simularIA(page, c, explicaciones)
      vigilarConsola(page, 'alumna')
      await page.goto('/')
      await entrarConId(page, id)
      const unida = await page.request.post('/api/classrooms/join', { data: { code: c.codigo } })
      expect(unida.ok(), await unida.text()).toBe(true)

      await empezar(page, c, 'dedo')
      await hacerLaTarea(page, c, 'bien', 'dedo')
      await revisarResultados(page, c, 'bien', 390, explicaciones)

      const base = await enLaBase(sql, id)
      registrar('bien base', base)
      const calificadas = numeros.filter((n) => !sinCalificar(n, 'bien')).length
      expect.soft(base.intento).toMatchObject({ total_questions: numeros.length, correct_answers: calificadas, incorrect_answers: 0, ungraded_answers: numeros.length - calificadas })
      expect.soft(Number(base.intento.score)).toBe(10)
      expect.soft(base.filas.map((f) => [f.question_id, f.question_type, f.is_correct])).toEqual(delCaso(c).map(({ q, n }) => [q.id, q.type, sinCalificar(n, 'bien') ? null : true]))
      const pantalla = await page.locator('main').last().innerText()
      expect.soft(pantalla, 'resultados: aciertos como en la base').toContain(`${calificadas} de ${calificadas}`)

      await page.goto('/history', { timeout: 120_000 })
      const fila = contenido(page).locator('[data-intento]').first()
      await expect(fila).toBeVisible({ timeout: 60_000 })
      await page.waitForLoadState('networkidle').catch(() => {})
      await fila.tap()
      await revisarDetalle(page, c, 'bien', 390)
      // Respondió todo bien (el ensayo espera a la docente): no puede quedar ningún «error que se repite».
      await page.waitForLoadState('networkidle').catch(() => {})
      const errores = await sql`SELECT topic_name, misconception_type FROM student_misconceptions WHERE user_id = ${id}`
      registrar('bien errores que se repiten', errores)
      expect.soft(errores, 'sin errores que se repiten para quien respondió todo bien').toEqual([])
      // Y en pantalla: la pestaña, releída de la base, va sin número.
      await page.reload()
      await expect(contenido(page).locator('[data-intento]').first()).toBeVisible({ timeout: 60_000 })
      await page.waitForLoadState('networkidle').catch(() => {})
      await expect.soft(page.getByRole('tab', { name: /Errores que se repiten/ }), 'la pestaña no cuenta lo que está sin calificar').toHaveText('Errores que se repiten')
      expect.soft(await fila.innerText(), 'Mi progreso: nota y aciertos como en la base').toMatch(new RegExp(`10 de 10[\\s\\S]*${calificadas}\\/${calificadas}${calificadas < numeros.length ? ' calificadas' : ''}`))

      expect(anotaciones, 'problemas encontrados').toEqual([])
    })

    test(`invitado · 1280 · solo teclado · todo mal · ${nombre}`, async ({ browser }) => {
      test.setTimeout(900_000)
      await armar(browser, numeros)
      const contexto = await browser.newContext({ baseURL: BASE, viewport: ANCHOS[1280], locale: 'es-AR' })
      c.contextos.push(contexto)
      await sinPrimeraVez(contexto)
      const unido = await contexto.request.post('/api/classrooms/join', { data: { code: c.codigo, displayName: 'eqc-c Invitado Prueba' }, timeout: 90_000 })
      expect(unido.ok(), await unido.text()).toBe(true)
      c.alumnoId = ((await (await contexto.request.get('/api/student/viewer', { timeout: 90_000 })).json()) as { id: string }).id
      const page = await contexto.newPage()
      const explicaciones: Record<string, unknown>[] = []
      await simularIA(page, c, explicaciones)
      vigilarConsola(page, 'invitado')

      await empezar(page, c, 'teclado')
      await hacerLaTarea(page, c, 'mal', 'teclado')
      await revisarResultados(page, c, 'mal', 1280, explicaciones)

      const base = await enLaBase(sql, c.alumnoId)
      registrar('mal base', base)
      const calificadas = numeros.filter((n) => !sinCalificar(n, 'mal')).length
      expect.soft(base.intento).toMatchObject({ total_questions: numeros.length, correct_answers: 0, incorrect_answers: calificadas, ungraded_answers: numeros.length - calificadas })
      expect.soft(Number(base.intento.score)).toBe(0)
      expect.soft(base.filas.map((f) => [f.question_id, f.question_type, f.is_correct])).toEqual(delCaso(c).map(({ q, n }) => [q.id, q.type, sinCalificar(n, 'mal') ? null : false]))
      const pantalla = await page.locator('main').last().innerText()
      expect.soft(pantalla, `resultados: 0 correctas y ${calificadas} incorrectas`).toMatch(new RegExp(`0\\s*\\n\\s*CORRECTAS[\\s\\S]*${calificadas}\\s*\\n\\s*INCORRECTAS`, 'i'))

      await page.goto(`/history?intento=${base.intento.id as number}`, { timeout: 120_000 })
      await revisarDetalle(page, c, 'mal', 1280)
      registrar('mal mi progreso pantalla', (await page.locator('#contenido').innerText()).slice(0, 600))

      expect(anotaciones, 'problemas encontrados').toEqual([])
    })
  }
})
