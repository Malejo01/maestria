import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, preguntasSimuladas, sqlDeStaging } from './ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING, saltearPrimeraVez } from './az-ayudas'
import { borrarTodo, crearDocente } from './ar1-ayudas'
import { armarBorrador, claveDeBorrador, serializarBorrador } from '../lib/borrador-cuestionario'
import { armarBorradorDelTP, claveDelTP } from '../lib/borrador-del-trabajo-practico'
import { TRABAJO_PRACTICO } from '../lib/textos'
import type { Answer, Question, QuizConfig } from '../lib/types'

/**
 * LS435 · Teclado en los marcos y en las capas de la noche (LS400, LS406, LS407, LS412). Solo Tab, Enter y Escape; sin IA
 * (las preguntas son fixtures y el borrador de /practicar se siembra en el almacenamiento del navegador).
 *
 *   1. «Saltar al contenido»: el primer Tab de cada marco (caparazón de docente y de alumno, entrada, hoja impresa y /admin si hay
 *      un usuario admin de staging) cae en el enlace, y Enter lleva el foco a `#contenido`.
 *   2. Cuestionario: se abre con Enter en «Empezar tarea»; al salir (Escape, «Salir»), el foco vuelve a ese botón (LS400).
 *   3. /practicar con una práctica empezada: la capa «Tenés un cuestionario empezado» retiene el Tab y Escape no la cierra (LS400).
 *   4. Recorrido guiado con un diálogo encima: el primer Escape cierra solo el diálogo, el segundo cierra la guía (LS407).
 *   5. Crear un grupo sin nombre: el foco va al campo y queda con `aria-invalid="true"` (LS412).
 *
 *   npx playwright test e2e/teclado-capas.spec.ts --workers=1      (con `npm run dev:staging`)
 *
 * Datos propios, prefijo `stg-ls435-`: un docente con su materia, su grupo y una tarea, y una alumna con cuenta en ese grupo.
 * Todo se borra en el `afterAll`. El marco de /admin usa al usuario de staging cuyo email es el admin del dev server
 * (`stg-admin-qa@staging.invalid`, el de `ADMIN_EMAILS` al arrancar; otro con `LS435_ADMIN_EMAIL`); si no existe, ese caso se salta.
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.use({ viewport: { width: 1280, height: 800 }, baseURL: BASE, trace: 'off' })
test.describe.configure({ mode: 'serial' })

const SUFIJO = `${Date.now().toString(36)}ls435`
const DOCENTE_ID = `stg-ls435-docente-${SUFIJO}`
const ALUMNA_ID = `stg-ls435-alumna-${SUFIJO}`
const MATERIA = `E2E LS435 Matemática ${SUFIJO}`
const ADMIN_EMAIL = process.env.LS435_ADMIN_EMAIL ?? 'stg-admin-qa@staging.invalid'
const MAX_TABS = 40

let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let docente: BrowserContext
let alumna: BrowserContext
let grupoId = 0
const contextos: BrowserContext[] = []

/** El contexto con la primera vez dada por vista (estos recorridos no la prueban: lo hace az-primera-vez). */
async function contextoConSesion(browser: import('@playwright/test').Browser, id: string) {
  const contexto = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 800 } })
  contextos.push(contexto)
  const page = await contexto.newPage()
  await page.goto('/')
  await entrarConId(page, id)
  await page.close()
  return contexto
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000)
  sql = await sqlDeStaging()
  await crearDocente(sql, { id: DOCENTE_ID, nombre: 'Docente Prueba LS435', modalidad: 'curso', planPago: true, nivelPlan: 3 })
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ALUMNA_ID}, ${`${ALUMNA_ID}@staging.invalid`}, 'Alumna Prueba LS435', 'ALUMNO', true, NOW(), NOW())
  `
  docente = await contextoConSesion(browser, DOCENTE_ID)
  const api = docente.request
  const temas = [{ id: 't1', name: 'Tema de prueba' }]
  const programa = await api.post('/api/teacher/programs', {
    data: {
      subjectName: MATERIA,
      units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
      pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con ejemplos y práctica guiada.' },
      nivel: 'Secundario',
      grado: '1er Año',
      createdFrom: 'manual',
    },
  })
  expect(programa.ok(), await programa.text()).toBe(true)
  const programaId = ((await programa.json()) as { program: { id: number } }).program.id
  const aula = await api.post('/api/teacher/classrooms', { data: { teacherProgramId: programaId, name: `E2E LS435 1.º A ${SUFIJO}` } })
  expect(aula.ok(), await aula.text()).toBe(true)
  const creada = ((await aula.json()) as { classroom: { id: number; join_code: string } }).classroom
  grupoId = creada.id
  const preguntas = preguntasSimuladas(3)
  const quiz = await api.post('/api/teacher/quizzes', {
    data: { teacherProgramId: programaId, title: `E2E LS435 Tarea ${SUFIJO}`, subjectName: MATERIA, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: preguntas.length, questions: preguntas },
  })
  expect(quiz.ok(), await quiz.text()).toBe(true)
  const quizId = ((await quiz.json()) as { quiz: { id: number } }).quiz.id
  const asignada = await api.post(`/api/teacher/classrooms/${grupoId}/assignments`, { data: { teacherQuizId: quizId } })
  expect(asignada.ok(), await asignada.text()).toBe(true)

  alumna = await contextoConSesion(browser, ALUMNA_ID)
  const unida = await alumna.request.post('/api/classrooms/join', { data: { code: creada.join_code } })
  expect(unida.ok(), await unida.text()).toBe(true)
})

test.afterAll(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  // CT3: la materia «Me preparo solo» de la alumna (personal) no la borra borrarTodo, que solo mira los programas de la docente.
  if (sql) await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNA_ID} AND personal = TRUE`.catch((e) => console.log('[teclado-capas] limpieza de la materia de la alumna:', String(e).slice(0, 160)))
  if (sql) await borrarTodo(sql, DOCENTE_ID, [ALUMNA_ID])
})

const ENFOCADO = () => {
  const e = document.activeElement as HTMLElement | null
  return {
    tag: e?.tagName ?? '',
    id: e?.id ?? '',
    texto: (e?.getAttribute('aria-label') ?? e?.innerText ?? '').trim().replace(/\s+/g, ' ').slice(0, 90),
    enCapa: Boolean(e?.closest('[role="dialog"][aria-modal="true"]')),
  }
}

/** Aprieta Tab hasta que el foco cae en un elemento cuyo texto coincide. Falla si el foco se pierde o pasan MAX_TABS. */
async function tabHasta(page: Page, nombre: RegExp, donde: string) {
  const visto: string[] = []
  for (let i = 0; i < MAX_TABS; i++) {
    await page.keyboard.press('Tab')
    const f = await page.evaluate(ENFOCADO)
    expect(f.tag, `el foco se perdió con Tab (${donde}, después de: ${visto.slice(-3).join(' > ') || 'el inicio'})`).not.toBe('BODY')
    visto.push(f.texto || `<${f.tag.toLowerCase()}>`)
    if (nombre.test(f.texto)) return
  }
  throw new Error(`Con Tab no se llegó a «${nombre}» (${donde}) en ${MAX_TABS} pasos; recorrido: ${visto.join(' > ')}`)
}

/** 1 · Primer Tab: «Saltar al contenido»; Enter lleva el foco a `#contenido`. */
async function saltarAlContenido(page: Page, ruta: string, marco: string) {
  await page.goto(ruta)
  await saltearPrimeraVez(page)
  // Se vuelve a abrir para empezar de cero, con el foco al inicio del documento.
  await page.goto(ruta)
  await esperarHidratacion(page)
  await page.keyboard.press('Tab')
  const enlace = page.getByRole('link', { name: 'Saltar al contenido' })
  await expect(enlace, `${marco}: el primer foco no es «Saltar al contenido»`).toBeFocused()
  await expect(enlace).toBeVisible()
  await page.keyboard.press('Enter')
  await expect
    .poll(async () => (await page.evaluate(ENFOCADO)).id, { timeout: 5_000, message: `${marco}: Enter en «Saltar al contenido» no llevó el foco a #contenido` })
    .toBe('contenido')
}

test.describe('LS435 · teclado en marcos y capas', () => {
  test('«Saltar al contenido» es el primer foco de cada marco y lleva a #contenido', async ({ browser }) => {
    test.setTimeout(180_000)
    const d = await docente.newPage()
    await saltarAlContenido(d, '/teacher', 'caparazón (docente)')
    await saltarAlContenido(d, `/teacher/grupos/${grupoId}/imprimir`, 'hoja impresa (focus)')
    await d.close()

    const a = await alumna.newPage()
    await saltarAlContenido(a, '/aulas', 'caparazón (alumna)')
    await a.close()

    const visitante = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 800 } })
    contextos.push(visitante)
    const v = await visitante.newPage()
    await saltarAlContenido(v, '/profes', 'entrada (visitante)')
    await v.close()
  })

  test('«Saltar al contenido» en /admin (usuario admin de staging, buscado por email)', async ({ browser }) => {
    // Solo se lee: el usuario admin no es de este spec y no se borra.
    const [admin] = (await sql`SELECT id FROM users WHERE email = ${ADMIN_EMAIL} LIMIT 1`) as { id: string }[]
    test.skip(!admin, `No hay un usuario de staging con el email ${ADMIN_EMAIL} (el admin del dev server).`)
    const contexto = await contextoConSesion(browser, admin.id)
    const p = await contexto.newPage()
    await saltarAlContenido(p, '/admin', 'admin')
    await p.close()
  })

  test('el cuestionario se abre con Enter y, al salir, el foco vuelve al botón que lo abrió', async () => {
    test.setTimeout(180_000)
    const page = await alumna.newPage()
    await page.goto('/aulas')
    await saltearPrimeraVez(page)
    await expect(page.getByText(MATERIA).first()).toBeVisible({ timeout: 30_000 })
    await esperarHidratacion(page)
    const empezar = page.getByRole('button', { name: 'Empezar tarea' }).first()
    await tabHasta(page, /^Empezar tarea(:|$)/, '/aulas hasta la tarea')
    await expect(empezar).toBeFocused()
    await page.keyboard.press('Enter')

    // Esc → «¿Salís del cuestionario?» → Tab hasta «Salir» → Enter.
    await expect(page.getByRole('radio').first()).toBeVisible({ timeout: 60_000 })
    await page.keyboard.press('Escape')
    const salida = page.getByRole('dialog', { name: '¿Salís del cuestionario?' })
    await expect(salida).toBeVisible()
    await tabHasta(page, /^Salir$/, 'diálogo de salida hasta «Salir»')
    await page.keyboard.press('Enter')
    await expect(salida).toBeHidden()
    await expect(page.getByRole('radio')).toHaveCount(0)
    // El foco no quedó en <body>: vuelve al botón que abrió el cuestionario.
    await expect(empezar, 'al salir del cuestionario el foco no volvió a «Empezar tarea»').toBeFocused()
    await page.close()
  })

  test('/practicar con una práctica empezada: Tab no sale de la capa y Escape no la cierra', async () => {
    test.setTimeout(120_000)
    const page = await alumna.newPage()
    await page.goto('/aulas')
    await saltearPrimeraVez(page)
    // El borrador sale de la misma función que lo arma en la app; el id de quien mira es el del viewer.
    const { id: viewerId } = (await (await page.request.get('/api/student/viewer')).json()) as { id: string }
    const preguntas = preguntasSimuladas(3) as unknown as Question[]
    const config: QuizConfig = { subject: 'e2e', subjectName: MATERIA, topics: [{ id: 'e2e', name: 'Tema de prueba' }], mode: 'practico', questionCount: 3 }
    const respuesta = {
      type: 'multiple_choice',
      questionId: preguntas[0].id,
      questionText: preguntas[0].question,
      isCorrect: true,
      topic: 'e2e',
      topicName: 'Tema de prueba',
      explanation: '',
      options: ['4', '5', '6', '7'],
      selectedAnswer: 0,
      correctAnswer: 0,
    } as unknown as Answer
    const borrador = armarBorrador({ config, questions: preguntas, answers: [respuesta], currentIndex: 1, startedAt: new Date().toISOString() }, { ahora: new Date() })
    expect(borrador, 'el borrador de la práctica se arma').not.toBeNull()
    await page.evaluate(([clave, valor]) => window.localStorage.setItem(clave, valor), [claveDeBorrador(viewerId, 'practica'), serializarBorrador(borrador!)])

    await page.goto('/practicar')
    const capa = page.getByRole('dialog', { name: 'Tenés un cuestionario empezado' })
    await expect(capa).toBeVisible({ timeout: 30_000 })
    // El foco entra a la capa y Tab / Shift+Tab no llegan a lo que quedó tapado. CS3: al pasar el último (o el primer) control el foco
    // da la vuelta dentro de la capa (useFocoDentro); ya no sale del documento ni un paso.
    const fondoActivo = () => page.evaluate(() => Array.from(document.body.children).filter((e) => !e.matches('script, style, link, template, nextjs-portal, [role="dialog"][aria-modal="true"]') && !e.hasAttribute('inert')).map((e) => e.tagName))
    expect(await fondoActivo(), 'el fondo de la capa del borrador no quedó inerte').toEqual([])
    // `<nextjs-portal>` es el indicador de las herramientas de desarrollo de Next (solo en `next dev`) y tiene varios controles propios: se lo
    // deja inerte para que no ensucie el recorrido (no es parte de la página).
    await page.evaluate(() => document.querySelectorAll('nextjs-portal').forEach((e) => e.setAttribute('inert', '')))
    // CS3: 0 pasos fuera del documento, en las dos direcciones, en más de una vuelta completa de la capa.
    for (const tecla of ['Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(tecla)
      const f = await page.evaluate(ENFOCADO)
      expect(f.tag, `${tecla} sacó el foco del documento (BODY)`).not.toBe('BODY')
      expect(f.enCapa, `${tecla} sacó el foco de la capa del borrador hacia el fondo (quedó en «${f.texto}», <${f.tag.toLowerCase()}>)`).toBe(true)
    }
    expect(await fondoActivo(), 'el fondo de la capa del borrador dejó de ser inerte').toEqual([])
    await page.keyboard.press('Escape')
    await expect(capa, 'Escape cerró la capa del borrador: tiene que quedarse hasta que se elija').toBeVisible()
    await page.evaluate((clave) => window.localStorage.removeItem(clave), claveDeBorrador(viewerId, 'practica'))
    await page.close()
  })

  test('CT3 · /autodidacta con un trabajo práctico empezado: Tab da la vuelta dentro de la capa, sin salir del documento, en 1280 y en 390', async () => {
    test.setTimeout(180_000)
    const page = await alumna.newPage()
    // Ni generar ni corregir: mostrar la capa no pide nada de IA. Se cuenta todo pedido a la ruta del trabajo práctico.
    let pedidosAlTP = 0
    await page.route('**/api/autodidacta/*/trabajo-practico', (ruta) => {
      pedidosAlTP += 1
      return ruta.abort()
    })
    await page.route('**/api/generate-quiz', (ruta) => ruta.abort())
    await page.goto('/aulas')
    await saltearPrimeraVez(page)
    const { id: viewerId } = (await (await page.request.get('/api/student/viewer')).json()) as { id: string }
    // La materia sale por la API sin IA, con los temas escritos (el camino de cm1-tp-retomado).
    const creada = await page.request.post('/api/autodidacta/materias', {
      data: {
        nombre: `E2E · LS435 TP ${SUFIJO}`,
        fechaExamen: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10),
        unidades: [{ name: 'Unidad 1', topics: [{ name: 'Tema A' }, { name: 'Tema B' }] }],
        area: 'ciencias_naturales',
      },
    })
    expect(creada.ok(), await creada.text()).toBe(true)
    const materiaId = ((await creada.json()) as { id: number }).id
    // El borrador sale de las mismas funciones que usa la app.
    const consignas = [1, 2, 3].map((n) => ({
      id: `ct3-c${n}`,
      tema: n === 3 ? 'Tema B' : 'Tema A',
      tipo: 'explicar' as const,
      enunciado: `Consigna ficticia número ${n}: explicá el tema con tus palabras.`,
      guia: 'Guía ficticia',
      criterios: ['Define el concepto', 'Da un ejemplo'],
    }))
    const borrador = armarBorradorDelTP(
      { programId: materiaId, temas: ['Tema A', 'Tema B'], consignas, firma: 'firma-de-prueba-ct3', emitidoEn: Date.now(), textos: { 'ct3-c1': 'Mi respuesta ficticia a la primera consigna, con bastante detalle.' } },
      { ahora: new Date() },
    )
    const clave = claveDelTP(viewerId, materiaId)
    await page.evaluate(([k, v]) => window.localStorage.setItem(k, v), [clave, JSON.stringify(borrador)])
    await page.close()

    // Una visita desde cero: pestaña nueva, sin la marca de salida de CQ7.
    const visita = await alumna.newPage()
    await visita.route('**/api/autodidacta/*/trabajo-practico', (ruta) => {
      pedidosAlTP += 1
      return ruta.abort()
    })
    try {
      await visita.goto(`/autodidacta/${materiaId}`)
      const capa = visita.getByRole('dialog', { name: TRABAJO_PRACTICO.empezado.titulo })
      const fondoActivo = () => visita.evaluate(() => Array.from(document.body.children).filter((e) => !e.matches('script, style, link, template, nextjs-portal, [role="dialog"][aria-modal="true"]') && !e.hasAttribute('inert')).map((e) => e.tagName))
      const vueltas = async (donde: string) => {
        await expect(capa).toBeVisible({ timeout: 30_000 })
        expect(await fondoActivo(), `${donde}: el fondo de la capa del trabajo práctico no quedó inerte`).toEqual([])
        // `<nextjs-portal>` es del modo desarrollo de Next y no es parte de la página.
        await visita.evaluate(() => document.querySelectorAll('nextjs-portal').forEach((e) => e.setAttribute('inert', '')))
        for (const tecla of ['Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
          await visita.keyboard.press(tecla)
          const f = await visita.evaluate(ENFOCADO)
          expect(f.tag, `${donde}: ${tecla} sacó el foco del documento (BODY)`).not.toBe('BODY')
          expect(f.enCapa, `${donde}: ${tecla} sacó el foco de la capa del trabajo práctico (quedó en «${f.texto}», <${f.tag.toLowerCase()}>)`).toBe(true)
        }
        expect(await fondoActivo(), `${donde}: el fondo dejó de ser inerte`).toEqual([])
        // Como la del cuestionario, esta capa no tiene Escape: se queda hasta que se elija.
        await visita.keyboard.press('Escape')
        await expect(capa, `${donde}: Escape cerró la capa del trabajo práctico`).toBeVisible()
      }
      await vueltas('1280')
      await visita.setViewportSize({ width: 390, height: 844 })
      await visita.reload()
      await vueltas('390')
      expect(pedidosAlTP, 'mostrar la capa no tiene que pedir nada a la ruta del trabajo práctico').toBe(0)
    } finally {
      await visita.evaluate((k) => window.localStorage.removeItem(k), clave).catch(() => {})
      await visita.close()
    }
  })

  test('CU5 · TP empezado: en la confirmación «¿Empezás de nuevo…?» Tab llega a «Sí, empezar de nuevo» y vuelve; Escape cierra y el foco vuelve a «Empezar de nuevo»', async () => {
    test.setTimeout(180_000)
    const page = await alumna.newPage()
    await page.route('**/api/autodidacta/*/trabajo-practico', (ruta) => ruta.abort())
    await page.route('**/api/generate-quiz', (ruta) => ruta.abort())
    await page.goto('/aulas')
    await saltearPrimeraVez(page)
    const { id: viewerId } = (await (await page.request.get('/api/student/viewer')).json()) as { id: string }
    const creada = await page.request.post('/api/autodidacta/materias', {
      data: {
        nombre: `E2E · CU5 TP ${SUFIJO}`,
        fechaExamen: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10),
        unidades: [{ name: 'Unidad 1', topics: [{ name: 'Tema A' }, { name: 'Tema B' }] }],
        area: 'ciencias_naturales',
      },
    })
    expect(creada.ok(), await creada.text()).toBe(true)
    const materiaId = ((await creada.json()) as { id: number }).id
    const consignas = [1, 2].map((n) => ({
      id: `cu5-c${n}`,
      tema: 'Tema A',
      tipo: 'explicar' as const,
      enunciado: `Consigna ficticia número ${n}: explicá el tema con tus palabras.`,
      guia: 'Guía ficticia',
      criterios: ['Define el concepto', 'Da un ejemplo'],
    }))
    const borrador = armarBorradorDelTP(
      { programId: materiaId, temas: ['Tema A', 'Tema B'], consignas, firma: 'firma-de-prueba-cu5', emitidoEn: Date.now(), textos: { 'cu5-c1': 'Mi respuesta ficticia a la primera consigna, con bastante detalle.' } },
      { ahora: new Date() },
    )
    const clave = claveDelTP(viewerId, materiaId)
    await page.evaluate(([k, v]) => window.localStorage.setItem(k, v), [clave, JSON.stringify(borrador)])
    await page.close()

    const visita = await alumna.newPage()
    await visita.route('**/api/autodidacta/*/trabajo-practico', (ruta) => ruta.abort())
    try {
      await visita.goto(`/autodidacta/${materiaId}`)
      const capa = visita.getByRole('dialog', { name: TRABAJO_PRACTICO.empezado.titulo })
      await expect(capa).toBeVisible({ timeout: 30_000 })
      const abrir = capa.getByRole('button', { name: TRABAJO_PRACTICO.empezado.empezarDeNuevo })
      const confirmacion = visita.getByRole('alertdialog')
      const si = confirmacion.getByRole('button', { name: TRABAJO_PRACTICO.empezado.confirmar.si })
      const volver = confirmacion.getByRole('button', { name: TRABAJO_PRACTICO.empezado.confirmar.no })
      await abrir.click()
      await expect(confirmacion).toBeVisible()
      await expect(volver).toBeFocused()
      // Tab desde «Volver» llega a «Sí, empezar de nuevo» y da la vuelta (P1-1).
      await visita.keyboard.press('Tab')
      await expect(si, 'Tab desde «Volver» tiene que llegar a «Sí, empezar de nuevo»').toBeFocused()
      await visita.keyboard.press('Tab')
      await expect(volver, 'Tab desde el último control da la vuelta dentro de la confirmación').toBeFocused()
      // Escape cierra la confirmación y el foco vuelve a «Empezar de nuevo», no a <body> (P1-2).
      await visita.keyboard.press('Escape')
      await expect(confirmacion).toBeHidden()
      await expect(abrir, 'el foco vuelve a «Empezar de nuevo»').toBeFocused()
      // Lo mismo con «Volver».
      await abrir.click()
      await expect(confirmacion).toBeVisible()
      await volver.click()
      await expect(confirmacion).toBeHidden()
      await expect(abrir).toBeFocused()
    } finally {
      await visita.evaluate((k) => window.localStorage.removeItem(k), clave).catch(() => {})
      await visita.close()
    }
  })

  test('recorrido guiado con un diálogo encima: el primer Escape cierra solo el diálogo', async () => {
    test.setTimeout(120_000)
    const page = await docente.newPage()
    await page.goto('/teacher?vista=grupos')
    await saltearPrimeraVez(page)
    const pasos = [
      { ruta: '/teacher?vista=grupos', objetivo: 'crear-grupo', texto: 'Acá creás un grupo.' },
      { ruta: '/teacher?vista=grupos', objetivo: 'crear-grupo', texto: 'Y listo.' },
    ]
    await page.evaluate((p) => window.sessionStorage.setItem('maestria-recorrido', JSON.stringify({ pasos: p, indice: 0 })), pasos)
    await page.goto('/teacher?vista=grupos')
    const globo = page.locator('[data-recorrido-globo]') // fuera de #contenido: el globo del recorrido, en un portal al body
    await expect(globo).toBeVisible({ timeout: 30_000 })

    const crear = contenido(page).locator('[data-recorrido="crear-grupo"]').first()
    await crear.focus()
    await page.keyboard.press('Enter')
    const dialogo = page.getByRole('dialog', { name: /Crear un (grupo|curso)/ })
    await expect(dialogo).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(dialogo).toBeHidden()
    await expect(globo, 'el primer Escape también cerró la guía: era del diálogo').toBeVisible()
    await page.keyboard.press('Escape')
    await expect(globo, 'el segundo Escape no cerró la guía').toBeHidden()
    await page.close()
  })

  test('crear un grupo sin nombre: el foco va al campo y queda con aria-invalid', async () => {
    test.setTimeout(120_000)
    const page = await docente.newPage()
    await page.goto('/teacher?vista=grupos')
    await saltearPrimeraVez(page)
    await esperarHidratacion(page)
    await page.getByRole('button', { name: /Crear (grupo|curso)/ }).first().focus()
    await page.keyboard.press('Enter')
    const dialogo = page.getByRole('dialog', { name: /Crear un (grupo|curso)/ })
    await expect(dialogo).toBeVisible()
    // Con una sola materia ya viene elegida: solo falta el nombre.
    const nombre = dialogo.getByRole('textbox', { name: /Nombre del (grupo|curso)/ })
    await dialogo.getByRole('button', { name: /Crear (grupo|curso)/ }).focus()
    await page.keyboard.press('Enter')
    await expect(nombre, 'con el nombre vacío el foco no fue al campo').toBeFocused()
    await expect(nombre).toHaveAttribute('aria-invalid', 'true')
    await expect(dialogo.getByText(/Ponele un nombre al (grupo|curso)\./)).toBeVisible()
    await page.close()
  })
})
