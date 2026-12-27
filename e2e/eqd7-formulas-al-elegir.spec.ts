/**
 * EQD7.1 en el navegador: fórmulas en ordenar, unir, completar (lista y arrastrar) y palabra faltante; arrastrar en táctil; la
 * numérica mal; la nota contra la devolución en Mi progreso y en la campanita. Datos `eqd7-` creados y borrados por el spec; sin
 * IA: las rutas de IA se cortan y las entregas para corregir se cargan por SQL.
 *
 *   E2E_BASE=http://localhost:3410 npx playwright test e2e/eqd7-formulas-al-elegir.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, sinViolacionesGraves } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { AVISOS, CUESTIONARIO_A_PANTALLA, ENSAYO } from '../lib/textos'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

let sql: Sql
let suf = ''
let docentes: string[] = []
let alumnos: string[] = []
let contextos: BrowserContext[] = []

test.beforeEach(async () => {
  test.setTimeout(420_000)
  sql = await sqlDeStaging()
  suf = Date.now().toString(36)
  docentes = []
  alumnos = []
  contextos = []
})
test.afterEach(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  for (const id of alumnos) await sql`DELETE FROM quiz_attempts WHERE user_id = ${id}`
  for (const id of docentes) await borrarTodo(sql, id, alumnos)
  await sql`DELETE FROM users WHERE id = ANY(${alumnos}::text[])`
})

async function contextoNuevo(browser: Browser, ancho = 390, tactil = false) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: ancho === 390 ? 844 : ancho === 768 ? 1024 : 800 }, hasTouch: tactil, isMobile: tactil, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(c)
  await sinPrimeraVez(c)
  for (const ia of ['**/api/explain-error', '**/api/generate-quiz', '**/api/quiz/grade-short-answer', '**/api/quiz/pista']) await c.route(ia, (r) => r.abort())
  return c
}
async function pedir<R>(page: Page, ruta: string, data: object): Promise<R> {
  const r = await page.request.post(ruta, { data, timeout: 90_000 })
  expect(r.ok(), `${ruta}: ${r.status()} ${await r.text()}`).toBe(true)
  return (await r.json()) as R
}
async function ir(page: Page, ruta: string) {
  await page.goto(ruta, { timeout: 120_000 })
  await esperarHidratacion(page)
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
}
const plano = (s: string) => s.replace(/\s+/g, ' ').trim()
const texto = async (l: Locator) => plano(await l.innerText())
async function axe(page: Page, donde: string) {
  for (const tema of ['claro', 'oscuro']) {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t }, tema)
    await page.waitForTimeout(700)
    let fallo = ''
    await sinViolacionesGraves(page, `${donde} (${tema})`).catch((e: Error) => { fallo = plano(e.message).slice(0, 900) })
    expect.soft(fallo, `axe ${donde} ${tema}`).toBe('')
  }
  await page.evaluate(() => { document.documentElement.dataset.theme = 'claro' })
  await page.waitForTimeout(700)
}

const temas = [{ id: 't1', name: 'Fracciones' }]

async function escenario(browser: Browser) {
  const docenteId = `eqd7-doc-${suf}`
  await crearDocente(sql, { id: docenteId, nombre: 'eqd7 Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 5 })
  docentes.push(docenteId)
  const page = await (await contextoNuevo(browser, 1280)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => { await b.click() })
  await entrarConId(page, docenteId)
  const materia = `eqd7 Mate ${suf}`
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqd7 Curso ${suf}` })
  return { docente: page, docenteId, materia, programaId: program.id, grupoId: classroom.id, codigo: classroom.join_code }
}
type Escenario = Awaited<ReturnType<typeof escenario>>

async function tarea(e: Escenario, titulo: string, lista: object[]) {
  const { quiz } = await pedir<{ quiz: { id: number } }>(e.docente, '/api/teacher/quizzes', {
    teacherProgramId: e.programaId, title: titulo, subjectName: e.materia, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: lista.length, questions: lista,
  })
  await pedir(e.docente, `/api/teacher/classrooms/${e.grupoId}/assignments`, { teacherQuizId: quiz.id, maxAttempts: 3 })
  const [fila] = (await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${e.grupoId} AND teacher_quiz_id = ${quiz.id}`) as { id: number }[]
  return { quizId: quiz.id, asignacionId: fila.id, titulo }
}

async function alumno(browser: Browser, e: Escenario, apodo: string, ancho: number, tactil = false) {
  const id = `eqd7-al-${apodo.toLowerCase()}-${suf}`
  const nombre = `eqd7 ${apodo} ${suf}`
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, nivel, grado, created_at, updated_at) VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, 'ALUMNO', true, 'Secundario', '1er Año', NOW(), NOW())`
  alumnos.push(id)
  const contexto = await contextoNuevo(browser, ancho, tactil)
  const page = await contexto.newPage()
  await entrarConId(page, id)
  await pedir(page, '/api/classrooms/join', { code: e.codigo, displayName: nombre })
  return { id, nombre, contexto, page }
}

// ── 1 a 4 ───────────────────────────────────────────────────────────────────────────────────────

const F = {
  orden: ['$\\frac{1}{4}$', '$\\frac{1}{2}$', '$1\\frac{1}{2}$', '$\\sqrt{4}$', '$2^{3}$'],
  pares: [['$\\frac{2}{4}$', '$\\frac{1}{2}$'], ['$\\sqrt{16}$', '$2^{2}$'], ['$3^{2}$', '$\\sqrt{81}$'], ['Un alfajor', '$500']],
  lista: ['$\\frac{1}{2}$', '$2^{3}$', '$500', '$\\sqrt{9}$'],
  arrastre: ['$\\frac{3}{4}$', '$\\sqrt{16}$', '$1\\frac{1}{2}$', '$800', '$x^{2}$'],
  falta: ['$\\frac{3}{4}$', '$\\frac{2}{6}$', '$2^{2}$'],
}
const base = (n: string, question: string) => ({ id: `eqd7-${n}-${suf}`, topic: 't1', topicName: 'Fracciones', question, explanation: 'Se mira.' })
const preguntas = () => [
  { ...base('ord', 'eqd7 ORD Ordená de menor a mayor.'), type: 'ordering', items: F.orden },
  { ...base('uni', 'eqd7 UNI Uní cada una con su igual.'), type: 'matching', pairs: F.pares.map(([left, right]) => ({ left, right })), distractors: ['$1\\frac{3}{4}$'] },
  { ...base('sel', 'eqd7 SEL Completá.'), type: 'gapselect', text: 'La mitad es [[1]], dos al cubo es [[2]] y el alfajor sale [[3]].', choices: F.lista },
  { ...base('arr', 'eqd7 ARR Poné cada cosa en su lugar.'), type: 'ddwtos', text: 'Tres cuartos es [[1]], la raíz es [[2]], uno y medio es [[3]] y el jugo cuesta [[4]].', choices: F.arrastre },
  { ...base('fal', 'eqd7 FAL Elegí lo que falta.'), type: 'missing_word', text: 'Un medio más un cuarto es [[1]].', options: F.falta, correctAnswer: 0 },
  { ...base('mc', 'eqd7 MC ¿Cuánto es diez por diez?'), type: 'multiple_choice', options: ['$100$', '$200$', '$x^{2}$', '$500'], correctAnswer: 0 },
  { ...base('num', 'eqd7 NUM Escribí como decimal $\\frac{7}{2}$'), type: 'numeric', correctAnswer: 3.5 },
  { ...base('cal', 'eqd7 CAL Un bien cuesta 200 pesos y sube un 10 %. ¿Cuánto cuesta?'), type: 'calculated', plantilla: 'Un bien cuesta {p} pesos y sube un {x} %. ¿Cuánto cuesta?', formula: '{p} * (1 + {x} / 100)', variables: [{ name: 'p', min: 100, max: 500, decimals: 0 }, { name: 'x', min: 5, max: 20, decimals: 0 }], valores: { p: 200, x: 10 }, correctAnswer: 220, tolerance: 0 },
]

const capa = (page: Page) => page.getByRole('dialog', { name: CUESTIONARIO_A_PANTALLA.etiqueta })
const barra = (page: Page) => capa(page).locator('[data-quiz-action-bar]')

/** Lo que se ve y se oye de la pregunta: LaTeX en crudo, desbordes y botones con fórmula. */
async function medir(page: Page, donde: string) {
  const m = await capa(page).evaluate((raiz) => {
    const crudo = (s: string) => s.replace(/\$(500|800)(?![\d])/g, '«precio»').match(/.{0,20}(\\[a-zA-Z]+|\$|\^\{).{0,20}/g) ?? []
    const c = raiz.cloneNode(true) as HTMLElement
    c.querySelectorAll('.katex-mathml, style, script').forEach((x) => x.remove())
    // Nodo por nodo: pegados, «$500» y la opción que sigue se leerían como otra cosa.
    const trozos: string[] = []
    const camina = document.createTreeWalker(c, NodeFilter.SHOW_TEXT)
    while (camina.nextNode()) trozos.push(camina.currentNode.textContent ?? '')
    const enTexto = trozos.flatMap(crudo)
    const enNombres = [...raiz.querySelectorAll('[aria-label], [title]')].flatMap((x) => crudo(`${x.getAttribute('aria-label') ?? ''} ${x.getAttribute('title') ?? ''}`))
    const fuera: string[] = []
    for (const el of raiz.querySelectorAll<HTMLElement>('button, select, input, li, p, .katex-html')) {
      if (el.closest('.katex-mathml') || el.closest('.sr-only')) continue
      const r = el.getBoundingClientRect()
      if (r.width && (r.right > window.innerWidth + 1 || r.left < -1)) fuera.push(`${el.tagName} ${Math.round(r.left)}-${Math.round(r.right)} ${(el.textContent ?? '').slice(0, 30)}`)
    }
    const recortes = [...raiz.querySelectorAll<HTMLElement>('main *, main')]
      .filter((el) => !el.closest('.katex, .sr-only') && el.tagName !== 'SELECT' && el.tagName !== 'TEXTAREA' && el.tagName !== 'INPUT' && getComputedStyle(el).overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 2)
      .map((el) => `${el.tagName}.${String(el.className).slice(0, 40)} ${el.scrollWidth}/${el.clientWidth}`)
    const botones = [...raiz.querySelectorAll<HTMLElement>('button[data-palabra], button[data-hueco], [role="radio"]')]
      .filter((b) => b.querySelector('.katex'))
      .map((b) => {
        const r = b.getBoundingClientRect()
        const k = b.querySelector('.katex-html')!.getBoundingClientRect()
        return { alto: Math.round(r.height), ancho: Math.round(r.width), entra: k.left >= r.left - 1 && k.right <= r.right + 1 && k.top >= r.top - 2 && k.bottom <= r.bottom + 2 }
      })
    return { enTexto: enTexto.slice(0, 4), enNombres: enNombres.slice(0, 4), fuera: fuera.slice(0, 4), recortes: recortes.slice(0, 4), botones, doc: document.documentElement.scrollWidth - document.documentElement.clientWidth }
  })
  const arbol = await capa(page).ariaSnapshot()
  const nombres = [...arbol.matchAll(/- (button|radio|combobox|option) "((?:[^"\\]|\\.)*)"/g)].map((x) => `${x[1]}:${x[2]}`)
  const sucios = nombres.filter((n) => /\$(?!500|800)|\\\\[a-zA-Z]/.test(n))
  const malos = m.botones.filter((b) => !b.entra || b.alto < 44)
  console.log(`[eqd7 1] ${donde}: crudo ${JSON.stringify(m.enTexto)} · nombres crudos ${JSON.stringify([...m.enNombres, ...sucios])} · fuera ${JSON.stringify(m.fuera)} · recortes ${JSON.stringify(m.recortes)} · botones con fórmula ${m.botones.length}, mal ${JSON.stringify(malos)} · doc ${m.doc}`)
  expect.soft(m.enTexto, `${donde}: LaTeX a la vista`).toEqual([])
  expect.soft([...m.enNombres, ...sucios], `${donde}: nombre accesible con LaTeX`).toEqual([])
  expect.soft(m.fuera, `${donde}: fuera de la pantalla`).toEqual([])
  expect.soft(m.recortes, `${donde}: recortado`).toEqual([])
  expect.soft(malos, `${donde}: botón con fórmula cortada o de menos de 44 px`).toEqual([])
  expect.soft(m.doc, donde).toBeLessThanOrEqual(0)
  return { nombres, arbol }
}

type Modo = 'bien' | 'mal'
const claveDe = async (page: Page) => (await texto(capa(page).locator('main').first())).match(/eqd7 (ORD|UNI|SEL|ARR|FAL|MC|NUM|CAL)/)?.[1] ?? '?'

async function responder(page: Page, clave: string, modo: Modo, tactil: boolean, ancho: number, detalle: boolean) {
  const c = capa(page)
  const tocar = (l: Locator) => (tactil ? l.tap() : l.click())
  const bien = modo === 'bien'
  // Ítems y palabras se mezclan en cada intento: se buscan por su TeX, nunca por posición.
  const dibujada = (l: Locator, f: string) =>
    f.startsWith('$') && /^\$\d+$/.test(f) ? l.filter({ hasText: f }) : l.filter({ has: page.locator('annotation', { hasText: new RegExp(`^${f.slice(1, -1).replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')}$`) }) })
  if (clave === 'ORD') {
    const items = () => c.locator('[data-elemento-orden]')
    const lugarDe = async (f: string) => {
      const id = await dibujada(items(), f).getAttribute('data-elemento-orden')
      return (await items().evaluateAll((l) => l.map((x) => x.getAttribute('data-elemento-orden')))).indexOf(id)
    }
    for (let p = 0; p < F.orden.length; p++) {
      for (let v = 0; v < 6 && (await lugarDe(F.orden[p])) > p; v++) {
        await tocar(dibujada(items(), F.orden[p]).locator('[data-mover="subir"]'))
        await page.waitForTimeout(350)
      }
    }
    if (!bien) await tocar(dibujada(items(), F.orden[0]).locator('[data-mover="bajar"]'))
    await page.waitForTimeout(400)
    if (detalle) console.log(`[eqd7 2] ${ancho} anuncio de ordenar: ${JSON.stringify(await c.getByRole('status').allInnerTexts())}`)
  } else if (clave === 'UNI') {
    for (let i = 0; i < F.pares.length; i++) await c.locator(`select[data-pareja="${i}"]`).selectOption(F.pares[bien ? i : (i + 1) % F.pares.length][1])
  } else if (clave === 'SEL') {
    const legibles = ['1/2', '2³', '$500']
    for (let n = 1; n <= 3; n++) await c.locator(`select[data-hueco="${n}"]`).selectOption({ label: legibles[bien ? n - 1 : n % 3] })
  } else if (clave === 'ARR') {
    const palabra = (i: number) => dibujada(c.locator('button[data-palabra]'), F.arrastre[i])
    const hueco = (n: number) => c.locator(`button[data-hueco="${n}"]`)
    if (detalle) {
      // 3 · tomar, soltar tocando de nuevo y volver a tomar.
      await tocar(palabra(2))
      const tomada = await texto(c.locator('main').first())
      console.log(`[eqd7 3] ${ancho} con la palabra en la mano: ${tomada.match(/Ahora[^.]*\.[^.]*\./)?.[0]} · anuncio ${JSON.stringify(await c.getByRole('status').allInnerTexts())}`)
      expect.soft(tomada).toContain('Para soltarla, tocala de nuevo.')
      expect.soft(tomada).not.toContain('Escape')
      await expect.soft(palabra(2)).toHaveAttribute('aria-pressed', 'true')
      await medir(page, `${ancho} con la palabra en la mano`)
      await tocar(palabra(2))
      await expect.soft(palabra(2), 'soltada').toHaveAttribute('aria-pressed', 'false')
      await expect.soft(c.locator('main').first()).toContainText('Tocá una palabra.')
      await tocar(hueco(1))
      await expect.soft(hueco(1), 'sin nada en la mano, el hueco sigue vacío').toHaveAttribute('aria-label', /vacío/)
    }
    for (let n = 1; n <= 4; n++) {
      await tocar(palabra(bien ? n - 1 : n % 4))
      await tocar(hueco(n))
    }
    if (detalle) console.log(`[eqd7 2] ${ancho} huecos: ${JSON.stringify(await Promise.all([1, 2, 3, 4].map((n) => hueco(n).getAttribute('aria-label'))))} · anuncio ${JSON.stringify(await c.getByRole('status').allInnerTexts())}`)
  } else if (clave === 'FAL') {
    const tex = bien ? '\\frac{3}{4}' : '\\frac{2}{6}'
    await tocar(c.getByRole('radio').filter({ hasText: tex }))
  } else if (clave === 'MC') {
    await tocar(c.getByRole('radio').filter({ has: page.locator('annotation', { hasText: new RegExp(`^${bien ? '100' : '200'}$`) }) }))
  } else {
    const valor = clave === 'NUM' ? (bien ? '3,5' : '2,5') : bien ? '220' : '210'
    await c.locator('main input[type="text"]').fill(valor)
  }
}

/** LaTeX en crudo dentro de una zona: en el texto (nodo por nodo, sin el MathML oculto) y en los nombres. */
const crudoDe = (zona: Locator) =>
  zona.evaluate((raiz) => {
    const crudo = (x: string) => x.replace(/\$(500|800)(?![\d])/g, '«precio»').match(/.{0,30}(\\[a-zA-Z]+|\$|\^\{).{0,30}/g) ?? []
    const c = raiz.cloneNode(true) as HTMLElement
    c.querySelectorAll('.katex-mathml, style, script').forEach((x) => x.remove())
    const trozos: string[] = []
    const camina = document.createTreeWalker(c, NodeFilter.SHOW_TEXT)
    while (camina.nextNode()) trozos.push(camina.currentNode.textContent ?? '')
    const nombres = [...raiz.querySelectorAll('[aria-label], [title]')].map((x) => `${x.getAttribute('aria-label') ?? ''} ${x.getAttribute('title') ?? ''}`)
    return { texto: trozos.flatMap(crudo).slice(0, 4), nombres: nombres.flatMap(crudo).slice(0, 4), formulas: raiz.querySelectorAll('.katex').length, precios: (c.textContent ?? '').match(/\$[58]00/g)?.length ?? 0 }
  })

async function mirarZona(page: Page, zona: Locator, donde: string, conRespuestas = true) {
  await page.waitForTimeout(1500)
  const m = await crudoDe(zona)
  const doc = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  console.log(`[eqd7 r] ${donde}: ${JSON.stringify(m)} · doc ${doc}`)
  expect.soft(m.texto, `${donde}: LaTeX a la vista`).toEqual([])
  expect.soft(m.nombres, `${donde}: nombre con LaTeX`).toEqual([])
  // Mi progreso no muestra la respuesta de las que están bien.
  if (conRespuestas) {
    expect.soft(m.formulas, `${donde}: hay fórmulas dibujadas`).toBeGreaterThan(0)
    expect.soft(m.precios, `${donde}: hay precios`).toBeGreaterThan(0)
  }
  expect.soft(doc, donde).toBeLessThanOrEqual(0)
}

/** La pantalla de resultados, con la lista abierta. */
async function resultados(page: Page, ancho: number, modo: Modo) {
  const boton = capa(page).getByRole('button', { name: modo === 'mal' ? /incorrectas/i : /correctas/i }).first()
  await boton.click({ timeout: 90_000 })
  await expect(boton).toHaveAttribute('aria-expanded', 'true')
  await mirarZona(page, capa(page), `${ancho} resultados ${modo}`)
  if (ancho === 390) await axe(page, `resultados ${modo}`)
  if (modo === 'mal' && ancho === 390) {
    await capa(page).getByText('Uní cada una con su igual').first().scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${carpetaDeCapturas('eqd')}/e7-resultados-390.png` })
  }
}

async function miProgreso(page: Page, ancho: number, modo: Modo, intentoId: number, cerrada = false) {
  await ir(page, `/history?intento=${intentoId}`)
  const zona = contenido(page)
  await expect(zona.getByText('eqd7 UNI', { exact: false }).first()).toBeVisible({ timeout: 90_000 })
  // Las respuestas plegadas se abren de a una.
  for (let i = 0; i < 12; i++) {
    const plegada = zona.locator('[aria-expanded="false"]').filter({ hasText: /eqd7 (ORD|UNI|SEL|ARR|FAL|MC|NUM|CAL)/ })
    if (!(await plegada.count())) break
    await plegada.first().click()
  }
  // EQD8.3 · Las piezas que viajan para dibujar lo elegido no agregan nada a `selectedText`.
  const api = (await (await page.request.get(`/api/quiz/attempt/${intentoId}`)).json()) as { answers?: { answer_payload?: Record<string, unknown> | null }[] }
  const conPartes = (api.answers ?? []).map((r) => r.answer_payload).filter((p): p is Record<string, unknown> => Array.isArray(p?.partesElegidas))
  console.log(`[eqd7 partes] ${ancho} ${modo}${cerrada ? ' cerrada' : ''}: ${api.answers?.length} respuestas, ${conPartes.length} con partes ${JSON.stringify(conPartes.map((p) => p.partesElegidas)).slice(0, 300)}`)
  expect.soft(api.answers?.length ?? 0, 'la API trae las respuestas').toBeGreaterThan(0)
  for (const p of conPartes) expect.soft((p.partesElegidas as unknown[]).join(''), 'partesElegidas = selectedText').toBe(p.selectedText)
  await mirarZona(page, zona, `${ancho} Mi progreso ${modo}${cerrada ? ', tarea cerrada' : ''}`, modo === 'mal')
  if (ancho === 390) await axe(page, `Mi progreso ${modo}`)
  if (modo === 'mal' && ancho === 390 && !cerrada) {
    await zona.getByText('eqd7 UNI', { exact: false }).first().scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${carpetaDeCapturas('eqd')}/e7-mi-progreso-390.png` })
  }
}

async function recorrer(page: Page, ancho: number, tactil: boolean, modo: Modo, titulo: string) {
  await ir(page, '/aulas')
  await contenido(page).getByRole('listitem').filter({ hasText: titulo }).first().getByRole('button', { name: /^(Empezar|Hacer otro intento|Seguir)/ }).click()
  await expect(capa(page)).toBeVisible({ timeout: 90_000 })
  const total = preguntas().length
  for (let i = 0; i < total; i++) {
    await expect(capa(page).getByText(`${i + 1}/${total}`, { exact: true })).toBeVisible({ timeout: 60_000 })
    await page.waitForTimeout(700)
    const clave = await claveDe(page)
    const donde = `${ancho} ${clave}`
    const verificar = barra(page).getByRole('button', { name: /^Verificar/ })
    if (modo === 'mal') {
      // Antes de verificar: nada marcado ni escrito como correcto.
      await medir(page, `${donde} antes`)
      const antes = await texto(capa(page))
      expect.soft(antes, `${donde} antes: nada revela la correcta`).not.toMatch(/Correctas?\b|iba:|Respuesta correcta/)
      await expect.soft(capa(page).locator('[data-estado-hueco]')).toHaveCount(0)
      if (clave === 'ARR' || clave === 'FAL' || clave === 'MC') {
        const cdp = await page.context().newCDPSession(page)
        const { nodes } = (await cdp.send('Accessibility.getFullAXTree')) as { nodes: { ignored?: boolean; role?: { value?: string }; name?: { value?: string } }[] }
        console.log(`[eqd7 2] ${donde} nombres que arma Chrome: ${JSON.stringify(nodes.filter((n) => !n.ignored && (n.role?.value === 'button' || n.role?.value === 'radio')).map((n) => `${n.role?.value}:${n.name?.value ?? ''}`))}`)
        await cdp.detach()
        const sinLetra = nodes.filter((n) => !n.ignored && n.role?.value === 'radio' && !(n.name?.value ?? '').replace(/^[A-E][.)]\s*/, '').trim())
        expect.soft(sinLetra.length, `${donde}: opciones sin nombre`).toBe(0)
        expect.soft(nodes.filter((n) => !n.ignored && n.role?.value === 'button' && !n.name?.value).length, `${donde}: botones sin nombre accesible`).toBe(0)
      }
      if (ancho === 390) await axe(page, `${donde} antes`)
    }
    await responder(page, clave, modo, tactil, ancho, modo === 'mal')
    if (modo === 'mal') {
      await medir(page, `${donde} respondida`)
      expect.soft(await texto(capa(page)), `${donde} respondida: nada revela la correcta`).not.toMatch(/Correctas?\b|iba:|Respuesta correcta/)
    }
    await expect(verificar).toBeEnabled({ timeout: 15_000 })
    if (tactil) await verificar.tap()
    else await verificar.click()
    const siguiente = barra(page).getByRole('button', { name: /^(Siguiente|Ver resultados)/ })
    await expect(siguiente).toBeVisible({ timeout: 60_000 })
    await page.waitForTimeout(900)
    await medir(page, `${donde} verificada ${modo}`)
    const t = await texto(capa(page))
    const incorrecta = t.indexOf('Respuesta incorrecta')
    if (modo === 'mal') expect.soft(incorrecta, `${donde}: dice que está mal`).toBeGreaterThanOrEqual(0)
    else {
      expect.soft(incorrecta, `${donde}: no dice que está mal`).toBe(-1)
      if (incorrecta >= 0) console.log(`[eqd7 bien] ${donde}: ${t.slice(0, 700)}`)
    }
    if (clave === 'NUM' || clave === 'CAL') {
      const veces = t.split('Respuesta correcta').length - 1
      console.log(`[eqd7 4] ${donde} ${modo}: incorrecta@${incorrecta} correcta@${t.indexOf('Respuesta correcta')} veces ${veces} · ${t.slice(Math.max(0, incorrecta), incorrecta + 120)}`)
      expect.soft(veces, `${donde}: la correcta, una sola vez`).toBe(modo === 'mal' ? 1 : 0)
      if (modo === 'mal') expect.soft(t.indexOf('Respuesta correcta'), `${donde}: primero «incorrecta»`).toBeGreaterThan(incorrecta)
    }
    if (ancho === 390 || (ancho === 1280 && modo === 'mal')) await axe(page, `${donde} verificada ${modo}`)
    if (modo === 'mal' && ancho === 390 && (clave === 'ARR' || clave === 'UNI')) {
      await page.setViewportSize({ width: 390, height: 1500 })
      await page.waitForTimeout(500)
      await page.screenshot({ path: `${carpetaDeCapturas('eqd')}/e7-${clave}-mal-390.png` })
      await page.setViewportSize({ width: 390, height: 844 })
    }
    if (tactil) await siguiente.tap()
    else await siguiente.click()
  }
}

for (const [ancho, tactil] of [[390, true], [768, true], [1280, false]] as const) {
  test(`1-4 · a ${ancho}: fórmulas al elegir, arrastrar y numérica; errar da mal y acertar da bien`, async ({ browser }) => {
    const e = await escenario(browser)
    const t = await tarea(e, `eqd7 Fórmulas ${suf}`, preguntas())
    const a = await alumno(browser, e, 'Ana', ancho, tactil)
    for (const [i, modo] of (['mal', 'bien'] as const).entries()) {
      await recorrer(a.page, ancho, tactil, modo, t.titulo)
      await expect.poll(async () => ((await sql`SELECT COUNT(*)::int AS n FROM quiz_attempts WHERE user_id = ${a.id}`) as { n: number }[])[0].n, { timeout: 90_000, message: 'se entrega' }).toBe(i + 1)
      const filas = (await sql`SELECT a.question_type, a.is_correct FROM quiz_answers a WHERE a.quiz_attempt_id = (SELECT MAX(id) FROM quiz_attempts WHERE user_id = ${a.id}) ORDER BY a.question_type`) as { question_type: string; is_correct: boolean }[]
      console.log(`[eqd7 1] ${ancho} servidor (${modo}): ${filas.map((f) => `${f.question_type}=${f.is_correct}`).join(' ')}`)
      if (modo === 'bien') console.log(`[eqd7 bien] ${ancho} guardado ${JSON.stringify(await sql`SELECT a.question_type, a.answer_payload FROM quiz_answers a WHERE a.is_correct IS NOT TRUE AND a.quiz_attempt_id = (SELECT MAX(id) FROM quiz_attempts WHERE user_id = ${a.id})`)}`)
      await resultados(a.page, ancho, modo)
      const [ultimo] = (await sql`SELECT MAX(id)::int AS id FROM quiz_attempts WHERE user_id = ${a.id}`) as { id: number }[]
      await miProgreso(a.page, ancho, modo, ultimo.id)
      expect.soft(filas).toHaveLength(preguntas().length)
      expect.soft(filas.filter((f) => f.is_correct !== (modo === 'bien')).map((f) => f.question_type), `servidor, ${modo}`).toEqual([])
    }
    // Cerrada, Mi progreso ya trae la correcta: el mismo intento errado, con precio y fórmula en las dos líneas.
    await sql`UPDATE classroom_assignments SET created_at = NOW() - INTERVAL '2 days', opens_at = NOW() - INTERVAL '2 days', due_at = NOW() - INTERVAL '1 minute' WHERE id = ${t.asignacionId}`
    const [primero] = (await sql`SELECT MIN(id)::int AS id FROM quiz_attempts WHERE user_id = ${a.id}`) as { id: number }[]
    await miProgreso(a.page, ancho, 'mal', primero.id, true)
  })
}

// ── coma decimal ────────────────────────────────────────────────────────────────────────────────

const CODIGO = ['range(0.5)', 'v1.5', '3.5 m']
const conComa = () => [
  { ...base('cm', 'eqd7 CM La varilla mide 2.5 m. ¿Cuál es una llamada de Python?'), type: 'multiple_choice', options: [...CODIGO, '4 m'], correctAnswer: 0 },
  { ...base('cs', 'eqd7 CS La varilla mide 2.5 m. Completá.'), type: 'gapselect', text: 'La llamada es [[1]] y la versión es [[2]].', choices: CODIGO },
  { ...base('ca', 'eqd7 CA La varilla mide 2.5 m. Arrastrá.'), type: 'ddwtos', text: 'La llamada es [[1]] y la versión es [[2]].', choices: CODIGO },
]

for (const ancho of [390, 1280]) {
  test(`coma decimal · a ${ancho}: la medida con coma; el código y la versión con punto`, async ({ browser }) => {
    const e = await escenario(browser)
    const t = await tarea(e, `eqd7 Coma ${suf}`, conComa())
    const a = await alumno(browser, e, 'Ana', ancho)
    const page = a.page
    await ir(page, '/aulas')
    await contenido(page).getByRole('listitem').filter({ hasText: t.titulo }).first().getByRole('button', { name: /^Empezar/ }).click()
    await expect(capa(page)).toBeVisible({ timeout: 90_000 })
    const revisar = async (zona: Locator, donde: string) => {
      const visto = await texto(zona)
      const opciones = (await zona.locator('option').allInnerTexts()).join(' | ')
      console.log(`[eqd7 c] ${ancho} ${donde}: «${visto.replaceAll(suf, '').slice(0, 500)}» · opciones «${opciones}»`)
      expect.soft(visto, `${donde}: la medida`).not.toMatch(/2\.5 ?m/)
      expect.soft(`${visto} ${opciones}`, `${donde}: código y versión con punto`).not.toMatch(/range\(0,5\)|v1,5/)
      return `${visto} ${opciones}`
    }
    for (let i = 0; i < 3; i++) {
      await expect(capa(page).getByText(`${i + 1}/3`, { exact: true })).toBeVisible({ timeout: 60_000 })
      await page.waitForTimeout(900)
      const clave = (await texto(capa(page).locator('main').first())).match(/eqd7 (CM|CS|CA)/)![1]
      const antes = await revisar(capa(page), `${clave} antes`)
      expect.soft(antes).toContain('2,5 m')
      expect.soft(antes).toContain('range(0.5)')
      expect.soft(antes).toContain('v1.5')
      if (clave === 'CM') await capa(page).getByRole('radio').filter({ hasText: 'v1.5' }).click()
      else if (clave === 'CS') for (const n of [1, 2]) await capa(page).locator(`select[data-hueco="${n}"]`).selectOption({ index: n })
      else {
        for (const [n, ficha] of [[1, 'v1.5'], [2, 'range(0.5)']] as const) {
          await capa(page).locator('button[data-palabra]').filter({ hasText: ficha }).click()
          await capa(page).locator(`button[data-hueco="${n}"]`).click()
        }
      }
      await revisar(capa(page), `${clave} respondida`)
      await barra(page).getByRole('button', { name: /^Verificar/ }).click()
      const siguiente = barra(page).getByRole('button', { name: /^(Siguiente|Ver resultados)/ })
      await expect(siguiente).toBeVisible({ timeout: 60_000 })
      await page.waitForTimeout(900)
      await revisar(capa(page), `${clave} verificada`)
      await siguiente.click()
    }
    const boton = capa(page).getByRole('button', { name: /incorrectas/i }).first()
    await boton.click({ timeout: 90_000 })
    await page.waitForTimeout(1500)
    await revisar(capa(page), 'resultados')
    await expect.poll(async () => ((await sql`SELECT COUNT(*)::int AS n FROM quiz_attempts WHERE user_id = ${a.id}`) as { n: number }[])[0].n, { timeout: 90_000, message: 'se entrega' }).toBe(1)
    const [ultimo] = (await sql`SELECT MAX(id)::int AS id FROM quiz_attempts WHERE user_id = ${a.id}`) as { id: number }[]
    await ir(page, `/history?intento=${ultimo.id}`)
    await expect(contenido(page).getByText('eqd7 CM', { exact: false }).first()).toBeVisible({ timeout: 90_000 })
    await page.waitForTimeout(1500)
    await revisar(contenido(page), 'Mi progreso')
  })
}

// ── 5 y 6 ───────────────────────────────────────────────────────────────────────────────────────

const LARGA = 'eqd7 Explicá con tus palabras por qué el orden de los sumandos no cambia el resultado.'
const CORTA = 'eqd7 ¿Cómo se llama esa propiedad?'
const RUBRICA = [{ criterio: 'Nombra la propiedad' }, { criterio: 'Da un ejemplo' }]
const paraCorregir = () => [
  { ...base('mc', 'eqd7 ¿Cuánto es 2 + 2?'), type: 'multiple_choice', options: ['4', '5', '6', '7'], correctAnswer: 0 },
  { ...base('lar', LARGA), type: 'essay', rubrica: RUBRICA },
  { ...base('cor', CORTA), type: 'short_answer', acceptedAnswers: ['conmutativa'] },
]

async function intentoPendiente(e: Escenario, userId: string, asignacionId: number) {
  const [q1, q2, q3] = paraCorregir()
  const [a] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, ungraded_answers, score, passed, completed_at, classroom_id, assignment_id)
    VALUES (${userId}, ${e.materia}, 'practico', ARRAY['Fracciones'], 3, 1, 0, 2, 10, true, NOW() - INTERVAL '1 hour', ${e.grupoId}, ${asignacionId})
    RETURNING id`) as { id: number }[]
  const meter = async (i: number, q: { id: string; question: string; type: string }, opciones: string[], elegida: number | null, payload: object, bien: boolean | null) =>
    ((await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name, created_at)
      VALUES (${a.id}, ${i}, ${q.id}, ${q.question}, ${q.type}, ${JSON.stringify(opciones)}::jsonb, ${elegida}, ${elegida === null ? null : 0}, ${JSON.stringify(payload)}::jsonb, ${bien}, 'Se mira.', 'Fracciones', NOW() - INTERVAL '1 hour')
      RETURNING id`) as { id: number }[])[0].id
  await meter(0, q1, ['4', '5', '6', '7'], 0, { options: ['4', '5', '6', '7'], selectedAnswer: 0, correctAnswer: 0 }, true)
  const larga = await meter(1, q2, [], null, { selectedText: 'Porque se juntan las mismas cosas.', rubrica: RUBRICA }, null)
  const corta = await meter(2, q3, [], null, { selectedText: 'la del orden', acceptedAnswers: ['conmutativa'] }, null)
  return { intentoId: a.id, larga, corta }
}

async function avisoDeCorreccion(page: Page) {
  await ir(page, '/aulas')
  await page.getByRole('button', { name: /^Avisos/ }).first().click()
  const panel = page.getByRole('dialog', { name: AVISOS.titulo })
  const fila = panel.locator('[data-aviso="tareaCorregida"]')
  await expect(fila).toHaveCount(1, { timeout: 30_000 })
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))))
  return { panel, fila, dice: await texto(fila) }
}

test('5-6 · corregida con 6 y con 4 y corta «Parcial»: dice cómo cuenta; el aviso trae la nota solo al final', async ({ browser }) => {
  const e = await escenario(browser)
  const t = await tarea(e, `eqd7 Para corregir ${suf}`, paraCorregir())
  for (const [apodo, notaLarga, ancho] of [['Seis', 6, 390], ['Cuatro', 4, 768]] as const) {
    const a = await alumno(browser, e, apodo, ancho)
    const i = await intentoPendiente(e, a.id, t.asignacionId)
    const nota = async () => ((await sql`SELECT score::float AS score, COALESCE(ungraded_answers, 0)::int AS sin FROM quiz_attempts WHERE id = ${i.intentoId}`) as { score: number; sin: number }[])[0]

    await pedir(e.docente, '/api/teacher/correcciones/cortas', { respuestaId: i.corta, valoracion: 'parcial' })
    const antes = await avisoDeCorreccion(a.page)
    console.log(`[eqd7 6] ${apodo}, falta la larga (${JSON.stringify(await nota())}): «${antes.dice}»`)
    expect.soft(antes.dice, 'con algo sin corregir, sin nota').not.toContain('Ese intento quedó en')

    await pedir(e.docente, `/api/teacher/correcciones/${i.larga}/confirmar`, { criterios: [], nota: notaLarga, devolucion: 'eqd7 Vas bien.' })
    const final = await nota()
    const despues = await avisoDeCorreccion(a.page)
    const enAviso = despues.dice.match(/Ese intento quedó en ([\d,]+)/)?.[1]
    console.log(`[eqd7 6] ${apodo}, todo corregido (${JSON.stringify(final)}): «${despues.dice}»`)
    const esperada = notaLarga === 6 ? 10 : 6.7
    expect.soft(Math.round(final.score * 10) / 10, 'la cuenta de la nota').toBe(esperada)
    expect.soft(Number((enAviso ?? '').replace(',', '.')), 'la nota del aviso es la de la base').toBe(esperada)
    if (notaLarga === 6) await axe(a.page, 'campanita con la nota')

    await despues.fila.getByRole('link').or(despues.fila.getByRole('button')).first().click()
    await a.page.waitForURL(/history/, { timeout: 60_000 })
    const zona = contenido(a.page)
    await expect(zona.getByText(ENSAYO.corregida(String(notaLarga)))).toBeVisible({ timeout: 60_000 })
    await a.page.waitForTimeout(1000)
    const visto = await texto(zona)
    console.log(`[eqd7 5] ${apodo} Mi progreso: ${visto.slice(0, 900)}`)
    expect.soft(visto).toContain(ENSAYO.cuentaEnLaNota(notaLarga === 6))
    const parcial = zona.locator('[data-revisada-por-tu-profe]')
    await expect.soft(parcial).toContainText('Parcial')
    await expect.soft(parcial).toContainText(ENSAYO.cuentaEnLaNota(true))
    const bienVeces = visto.split(ENSAYO.cuentaEnLaNota(true)).length - 1
    const malVeces = visto.split(ENSAYO.cuentaEnLaNota(false)).length - 1
    expect.soft([bienVeces, malVeces], 'corta parcial como bien; la larga según la nota').toEqual(notaLarga === 6 ? [2, 0] : [1, 1])
    expect.soft(visto, 'la nota en pantalla coincide con la del aviso').toContain(enAviso ?? '(sin nota)')
    expect.soft(await a.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
    await axe(a.page, `Mi progreso ${apodo} ${ancho}`)
    if (notaLarga === 4) {
      await a.page.setViewportSize({ width: 390, height: 844 })
      await a.page.waitForTimeout(800)
      await zona.getByText(ENSAYO.cuentaEnLaNota(false)).scrollIntoViewIfNeeded()
      await a.page.screenshot({ path: `${carpetaDeCapturas('eqd')}/e7-corregida-4-390.png` })
    }
  }
})
