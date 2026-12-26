/**
 * EQC9 · Una alumna en Matemática y Física de la misma docente, con el tema «Funciones» en las dos. Contra la base de verdad.
 *
 *   a. Calendario: el examen de Física solo dice que flojea «Funciones» si lo flojo es de Física (EQC8.5).
 *   b. La campanita avisa el examen con su tema, con la fecha solo en la ficha pedagógica (`leerExamenesCercanos`).
 *   c. Mi progreso: «Practicar esto» del tema de Física arma la práctica en el grupo de Física (EQC9.1).
 *   d. Ficha: «Armarle una tarea nueva» abre la materia del tema flojo (EQC9.1).
 *   e. «Entrar con Google» sin red no saca de la app; con red sale un solo pedido (EQC8.5).
 *   f. «Revisá y aprobá» a 360 y 390: el reporte no tapa «Aprobar y mandar» (EQC8.5).
 *
 * Sin IA, sin mails y sin llegar a Google. Cada caso arma lo suyo y el afterEach lo borra.
 *
 *   E2E_BASE=http://localhost:3400 npx playwright test e2e/eqc9-dos-materias.spec.ts --workers=1
 */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { borrarTodo, crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion } from './az-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { AVISOS, CALENDARIO_DE_EXAMENES, GRUPO, INGRESO, MI_PROGRESO, REPORTAR, REVISA_Y_APROBA } from '../lib/textos'

test.use({ trace: 'off', screenshot: 'off', video: 'off' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

let sql: Sql
let suf = ''
let docentes: string[] = []
let alumnos: string[] = []
let contextos: BrowserContext[] = []

test.beforeEach(async () => {
  test.setTimeout(240_000)
  sql = await sqlDeStaging()
  suf = Date.now().toString(36)
  docentes = []
  alumnos = []
  contextos = []
})

test.afterEach(async () => {
  for (const c of contextos) await c.close().catch(() => {})
  for (const id of docentes) await borrarTodo(sql, id, alumnos)
})

async function contextoNuevo(browser: Browser, ancho = 1280) {
  const c = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(c)
  await sinPrimeraVez(c)
  return c
}

async function docenteNueva(browser: Browser, modalidad: 'particular' | 'curso', ancho = 1280) {
  const id = `eqc9-doc-${suf}`
  await crearDocente(sql, { id, nombre: 'eqc9 Docente Prueba', modalidad, planPago: true, nivelPlan: 5 })
  docentes.push(id)
  const page = await (await contextoNuevo(browser, ancho)).newPage()
  await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (boton) => {
    await boton.click()
  })
  await entrarConId(page, id)
  return { id, page }
}

async function pedir<T>(page: Page, ruta: string, data: object): Promise<T> {
  const r = await page.request.post(ruta, { data, timeout: 90_000 })
  expect(r.ok(), `${ruta}: ${r.status()} ${await r.text()}`).toBe(true)
  return (await r.json()) as T
}

interface Grupo {
  id: number
  codigo: string
  programaId: number
  materia: string
}

/** Las dos materias tienen «Funciones»; Matemática además tiene «Sumas». */
async function grupoNuevo(page: Page, nombre: 'Matemática' | 'Física'): Promise<Grupo> {
  const materia = `eqc9 ${nombre} ${suf}`
  const temas = [{ id: 't1', name: 'Funciones' }, ...(nombre === 'Matemática' ? [{ id: 't2', name: 'Sumas' }] : [])]
  const { program } = await pedir<{ program: { id: number } }>(page, '/api/teacher/programs', {
    subjectName: materia,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '4to Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '4to Año',
    createdFrom: 'manual',
  })
  const { classroom } = await pedir<{ classroom: { id: number; join_code: string } }>(page, '/api/teacher/classrooms', { teacherProgramId: program.id, name: `eqc9 Grupo ${nombre} ${suf}` })
  return { id: classroom.id, codigo: classroom.join_code, programaId: program.id, materia }
}

/** Una alumna con cuenta que entra (con su sesión) a los grupos, en ese orden. */
async function alumna(browser: Browser, letra: string, grupos: Grupo[]) {
  const id = `eqc9-alu${letra}-${suf}`
  const nombre = `eqc9 Alumna ${letra} ${suf}`
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${id}, ${`${id}@staging.invalid`}, ${nombre}, 'ALUMNO', true, NOW(), NOW())
  `
  alumnos.push(id)
  const contexto = await contextoNuevo(browser, 390)
  const page = await contexto.newPage()
  await entrarConId(page, id)
  for (const g of grupos) await pedir(page, '/api/classrooms/join', { code: g.codigo })
  return { id, nombre, contexto, page }
}

/** Una práctica ya corregida en la base: `aciertos` de `total` respuestas de `tema`. */
async function entrega(userId: string, grupo: Grupo, tema: string, aciertos: number, total: number) {
  const nota = Number(((aciertos / total) * 10).toFixed(2))
  const [a] = (await sql`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, ungraded_answers, score, passed, classroom_id, assignment_id, attempt_number, completed_at)
    VALUES (${userId}, ${grupo.materia}, 'practico', ${[tema]}, ${total}, ${aciertos}, ${total - aciertos}, 0, ${nota}, ${nota >= 6}, ${grupo.id}, NULL, NULL, NOW())
    RETURNING id
  `) as { id: number }[]
  for (let i = 0; i < total; i++) {
    await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, topic_name, question_text, is_correct, question_type)
      VALUES (${a.id}, ${i}, ${`eqc9-r${a.id}-${i}`}, ${tema}, 'Pregunta de prueba', ${i < aciertos}, 'multiple_choice')
    `
  }
}

/** AAAA-MM-DD de acá a `dias`, en hora de Buenos Aires. */
function enDias(dias: number) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(Date.now() + dias * 86_400_000))
}

test('a · calendario: el examen de Física solo dice que flojea «Funciones» si lo flojo es de Física', async ({ browser }) => {
  const docente = await docenteNueva(browser, 'particular', 390)
  const mate = await grupoNuevo(docente.page, 'Matemática')
  const fisica = await grupoNuevo(docente.page, 'Física')
  const enMate = await alumna(browser, 'FlojaEnMate', [mate, fisica])
  const enFisica = await alumna(browser, 'FlojaEnFisica', [mate, fisica])
  await entrega(enMate.id, mate, 'Funciones', 0, 6)
  await entrega(enMate.id, fisica, 'Funciones', 4, 4)
  await entrega(enFisica.id, mate, 'Funciones', 4, 4)
  await entrega(enFisica.id, fisica, 'Funciones', 0, 6)
  for (const a of [enMate, enFisica]) {
    const r = await docente.page.request.patch(`/api/teacher/alumnos/${a.id}`, { data: { classroomId: fisica.id, preparacion: { tipo: 'mesa', otro: '', fecha: enDias(5) } }, timeout: 90_000 })
    expect(r.ok(), `preparación: ${r.status()} ${await r.text()}`).toBe(true)
  }

  const page = docente.page
  await page.goto('/teacher/calendario')
  await contenido(page).getByRole('button', { name: CALENDARIO_DE_EXAMENES.vista.lista, exact: true }).click()
  const tarjeta = (nombre: string) => contenido(page).getByRole('listitem').filter({ hasText: nombre })
  await expect(tarjeta(enMate.nombre)).toHaveCount(1, { timeout: 90_000 })
  await expect(tarjeta(enMate.nombre)).toContainText(fisica.materia)
  await expect(tarjeta(enMate.nombre), 'lo flojo es de Matemática: en el examen de Física no se dice').toContainText(CALENDARIO_DE_EXAMENES.sinFlojos)
  await expect(tarjeta(enMate.nombre)).not.toContainText('Funciones')
  await expect(tarjeta(enMate.nombre).getByRole('link', { name: CALENDARIO_DE_EXAMENES.armarDeLaMateria, exact: true })).toHaveAttribute('href', new RegExp(`materia=${fisica.programaId}(?!\\d)`))
  await expect(tarjeta(enFisica.nombre)).toContainText(CALENDARIO_DE_EXAMENES.flojea('Funciones'))
  await expect(tarjeta(enFisica.nombre).getByRole('link', { name: CALENDARIO_DE_EXAMENES.mandar, exact: true })).toHaveAttribute('href', new RegExp(`materia=${fisica.programaId}(?!\\d)`))
})

test('b · la campanita avisa el examen con su tema, con la fecha solo en la ficha pedagógica', async ({ browser }) => {
  const docente = await docenteNueva(browser, 'particular')
  const mate = await grupoNuevo(docente.page, 'Matemática')
  const fisica = await grupoNuevo(docente.page, 'Física')
  // (i) la materia de la ficha la cursa: en Matemática flojea más «Sumas», que no es del examen.
  const cursa = await alumna(browser, 'Cursa', [mate, fisica])
  await entrega(cursa.id, mate, 'Sumas', 0, 6)
  await entrega(cursa.id, fisica, 'Funciones', 1, 6)
  // (ii) la materia de la ficha no la cursa y está en un solo grupo.
  const unSolo = await alumna(browser, 'UnGrupo', [fisica])
  await entrega(unSolo.id, fisica, 'Funciones', 0, 6)
  // (iii) sin materia y en dos grupos.
  const sinMateria = await alumna(browser, 'SinMateria', [mate, fisica])
  await entrega(sinMateria.id, fisica, 'Funciones', 0, 6)

  const fecha = enDias(3)
  for (const [a, materiaId] of [
    [cursa, fisica.programaId],
    [unSolo, mate.programaId],
    [sinMateria, null],
  ] as const) {
    await sql`INSERT INTO fichas_alumno (teacher_id, user_id, materia_id, fecha_examen) VALUES (${docente.id}, ${a.id}, ${materiaId}, ${fecha}::date)`
  }
  const [{ n }] = (await sql`SELECT COUNT(*)::int AS n FROM classroom_members WHERE user_id = ANY(${alumnos}) AND fecha_examen IS NOT NULL`) as { n: number }[]
  expect(n, 'la fecha está solo en la ficha').toBe(0)

  const respuesta = await docente.page.request.get('/api/teacher/avisos', { timeout: 90_000 })
  expect(respuesta.ok(), await respuesta.text()).toBe(true)
  const { avisos } = (await respuesta.json()) as { avisos: { titulo: string; detalle: string; href: string }[] }
  const de = (id: string) => avisos.filter((x) => x.href === `/teacher/alumnos/${id}` && / rinde /.test(x.titulo))
  const resumen = (id: string) => de(id).map((x) => `${x.titulo.replace(/^.* rinde /, 'rinde ')} | ${x.detalle}`)

  expect.soft(de(cursa.id), '(i) hay aviso').toHaveLength(1)
  expect.soft(resumen(cursa.id)[0], '(i) el tema es el de Física').toContain('le cuesta «Funciones»')
  expect.soft(resumen(cursa.id)[0]).not.toContain('Sumas')
  expect.soft(de(unSolo.id), '(ii) hay aviso').toHaveLength(1)
  expect.soft(resumen(unSolo.id)[0], '(ii) el tema es el de su único grupo').toContain('le cuesta «Funciones»')
  expect.soft(de(sinMateria.id), '(iii) hay aviso').toHaveLength(1)
  expect.soft(resumen(sinMateria.id)[0], '(iii) sin saber la materia no nombra tema').not.toContain('le cuesta')
  expect.soft(resumen(sinMateria.id)[0]).not.toContain('Funciones')

  // Y lo que se ve al abrir la campanita.
  await docente.page.goto('/teacher')
  await docente.page.getByRole('button', { name: /^Avisos(:.*)?$/ }).click()
  await expect(docente.page.getByRole('dialog', { name: AVISOS.titulo }).getByText(de(cursa.id)[0].titulo, { exact: true }).first()).toBeVisible()
})

test('c · Mi progreso: «Practicar esto» de cada materia arma la práctica en su grupo', async ({ browser }) => {
  const docente = await docenteNueva(browser, 'particular')
  const mate = await grupoNuevo(docente.page, 'Matemática')
  const fisica = await grupoNuevo(docente.page, 'Física')
  const a = await alumna(browser, 'Practica', [mate, fisica])
  await entrega(a.id, mate, 'Funciones', 0, 6)
  await entrega(a.id, fisica, 'Funciones', 0, 6)

  const pedidos: { subject: string; teacherProgramId?: number; topics: { name: string }[] }[] = []
  await a.page.route('**/api/generate-quiz**', async (route) => {
    pedidos.push(route.request().postDataJSON())
    await route.fulfill({ status: 500, json: { error: 'eqc9: generación cortada' } })
  })
  await a.page.goto('/history')
  await esperarHidratacion(a.page)
  await contenido(a.page).getByRole('tab', { name: MI_PROGRESO.pestanas.temas, exact: true }).click()

  // Física primero; después Matemática, para que el orden de los grupos no lo acierte de casualidad.
  for (const g of [fisica, mate]) {
    const fila = contenido(a.page).getByRole('listitem').filter({ hasText: g.materia })
    await expect(fila).toHaveCount(1, { timeout: 60_000 })
    const antes = pedidos.length
    await fila.getByRole('button').click()
    await expect.poll(() => pedidos.length).toBe(antes + 1)
    expect.soft(pedidos[antes].teacherProgramId, `grupo de ${g.materia}`).toBe(g.programaId)
    expect.soft(pedidos[antes].subject).toBe(g.materia)
    expect.soft(pedidos[antes].topics.map((t) => t.name)).toEqual(['Funciones'])
    await expect(fila.getByRole('button')).toBeEnabled()
  }
})

test('d · la ficha: «Armarle una tarea nueva» abre la materia del tema flojo', async ({ browser }) => {
  const docente = await docenteNueva(browser, 'particular')
  const mate = await grupoNuevo(docente.page, 'Matemática')
  const fisica = await grupoNuevo(docente.page, 'Física')
  // Una floja en cada materia: cualquiera sea el orden de sus materias, una de las dos tiene la floja en la segunda.
  const casos = [
    { floja: fisica, otra: mate, alumna: await alumna(browser, 'FichaFisica', [mate, fisica]) },
    { floja: mate, otra: fisica, alumna: await alumna(browser, 'FichaMate', [mate, fisica]) },
  ]
  for (const c of casos) {
    await entrega(c.alumna.id, c.floja, 'Funciones', 0, 6)
    await entrega(c.alumna.id, c.otra, 'Funciones', 2, 2)
  }

  const page = docente.page
  for (const c of casos) {
    await page.goto(`/teacher/alumnos/${c.alumna.id}`)
    await esperarHidratacion(page)
    const enlace = contenido(page).getByRole('link', { name: 'Armarle una tarea nueva', exact: true })
    await expect(enlace).toHaveCount(1, { timeout: 90_000 })
    // El grupo y la ficha pedagógica llegan después del primer dibujo.
    await page.waitForLoadState('networkidle').catch(() => {})
    await expect.soft(enlace, `floja en ${c.floja.materia}`).toHaveAttribute('href', new RegExp(`materia=${c.floja.programaId}(?!\\d)`), { timeout: 8_000 })
  }
})

for (const donde of ['/sign-in', 'link del grupo'] as const) {
  test(`e · ${donde}: sin red «Entrar con Google» se queda con el aviso; con red el pedido sale una sola vez`, async ({ browser }) => {
    let ruta: string = donde
    let nombreDelBoton: string = INGRESO.conGoogle
    let aviso: string = INGRESO.email.sinConexion
    if (donde === 'link del grupo') {
      const docente = await docenteNueva(browser, 'curso')
      const grupo = await grupoNuevo(docente.page, 'Física')
      ruta = `/aula/${grupo.codigo}`
      nombreDelBoton = GRUPO.yaTengoCuenta
      aviso = GRUPO.sinConexion
    }
    const contexto = await contextoNuevo(browser, 390)
    const page = await contexto.newPage()
    const pedidos: string[] = []
    // A Google no se llega: la respuesta del pedido apunta a una dirección que contesta 204 (la página no cambia).
    await contexto.route('https://accounts.google.com/**', (route) => route.fulfill({ status: 204, body: '' }))
    await contexto.route('**/api/auth/signin/google**', async (route) => {
      pedidos.push(route.request().method())
      await route.fulfill({ json: { url: 'https://accounts.google.com/eqc9-cortado' } })
    })
    await page.goto(ruta)
    await esperarHidratacion(page)
    const boton = contenido(page).getByRole('button', { name: nombreDelBoton, exact: true })
    await expect(boton).toBeVisible({ timeout: 90_000 })
    await page.waitForLoadState('networkidle').catch(() => {})
    const url = page.url()

    await contexto.setOffline(true)
    await boton.click()
    await expect(contenido(page).getByRole('alert').filter({ hasText: aviso })).toBeVisible()
    await page.waitForTimeout(1500)
    expect(page.url(), 'sigue en la misma página').toBe(url)
    await expect(boton).toBeEnabled()
    expect(pedidos).toEqual([])

    await contexto.setOffline(false)
    // Los proveedores tardan: el segundo toque llega con el primero en curso.
    await contexto.route('**/api/auth/providers', async (route) => {
      await new Promise((r) => setTimeout(r, 1000))
      await route.continue()
    })
    await boton.evaluate((b: HTMLButtonElement) => {
      b.click()
      b.click()
    })
    await expect.poll(() => pedidos.length, { timeout: 30_000 }).toBeGreaterThan(0)
    await page.waitForTimeout(2500)
    expect(pedidos).toEqual(['POST'])
    expect(page.url()).toBe(url)
  })
}

test('f · «Revisá y aprobá» a 360 y 390: el botón de reportar no tapa «Aprobar y mandar»', async ({ browser }) => {
  const docente = await docenteNueva(browser, 'curso')
  const grupo = await grupoNuevo(docente.page, 'Matemática')
  const preguntas = [1, 2, 3, 4, 5, 6].map((i) => ({ id: `eqc9-q${i}-${suf}`, topic: 't1', topicName: 'Funciones', type: 'multiple_choice', question: `¿Cuánto vale f(${i}) si f(x) = 2x?`, options: [`${i * 2}`, `${i * 2 + 1}`, `${i * 2 + 2}`, `${i * 2 + 3}`], correctAnswer: 0, explanation: 'Se reemplaza x.' }))
  const { quiz } = await pedir<{ quiz: { id: number } }>(docente.page, '/api/teacher/quizzes', {
    teacherProgramId: grupo.programaId, title: `eqc9 Funciones para revisar ${suf}`, subjectName: grupo.materia, mode: 'practico', status: 'saved', selectedTopics: [{ id: 't1', name: 'Funciones' }], questionCount: preguntas.length, questions: preguntas,
  })
  const carpeta = carpetaDeCapturas('eqc/verif-eqc9')
  mkdirSync(carpeta, { recursive: true })
  const page = docente.page

  for (const ancho of [360, 390]) {
    await page.setViewportSize({ width: ancho, height: 800 })
    await page.goto(`/teacher?seccion=tareas&revisar=${quiz.id}`)
    const aprobar = contenido(page).getByRole('button', { name: REVISA_Y_APROBA.aprobarYMandar, exact: true })
    await expect(aprobar).toBeVisible({ timeout: 90_000 })
    await page.waitForTimeout(1500)

    for (const donde of ['arriba', 'abajo'] as const) {
      await page.evaluate((d) => window.scrollTo(0, d === 'arriba' ? 0 : document.documentElement.scrollHeight), donde)
      await page.waitForTimeout(600)
      const medida = await aprobar.evaluate((boton) => {
        const r = boton.getBoundingClientRect()
        // Lo que recibe el dedo en el centro y cerca de cada esquina del botón.
        const puntos = [[r.x + r.width / 2, r.y + r.height / 2], [r.x + 6, r.y + 6], [r.right - 6, r.y + 6], [r.x + 6, r.bottom - 6], [r.right - 6, r.bottom - 6]]
        const barra = boton.closest('[data-barra-fija]') as HTMLElement
        return {
          tapado: puntos.filter(([x, y]) => !boton.contains(document.elementFromPoint(x, y))).length,
          alto: r.height,
          ancho: r.width,
          derecha: r.right,
          altoDeLaBarra: barra.getBoundingClientRect().height,
          desborde: document.documentElement.scrollWidth - window.innerWidth,
        }
      })
      console.log(`[eqc9 f] ${ancho} ${donde}: ${JSON.stringify(medida)}`)
      expect.soft(medida.tapado, `${ancho} ${donde}: puntos tapados`).toBe(0)
      expect.soft(medida.alto, `${ancho} ${donde}: alto para el dedo, en un renglón`).toBeGreaterThanOrEqual(44)
      expect.soft(medida.alto).toBeLessThanOrEqual(48)
      expect.soft(medida.derecha).toBeLessThanOrEqual(ancho)
      expect.soft(medida.desborde).toBeLessThanOrEqual(0)
      // Un solo control de reporte, y es el de la barra.
      await expect.soft(page.getByRole('button', { name: REPORTAR.abrir, exact: true })).toHaveCount(1)
      await expect.soft(contenido(page).locator('[data-barra-fija]').getByRole('button', { name: REPORTAR.abrir, exact: true })).toHaveCount(1)
      await page.screenshot({ path: `${carpeta}/revisa-y-aproba-${ancho}-${donde}.png` })
    }
  }
})
