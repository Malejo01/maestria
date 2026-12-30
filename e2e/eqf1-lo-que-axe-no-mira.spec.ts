/**
 * EQF1.1 · El lado del alumno con las cuatro pruebas de WCAG 2.2 AA que axe no hace (`aa-ayudas.ts`): 320 px, texto espaciado, foco
 * tapado y tamaño de lo que se toca. Junta todos los problemas y falla al final con la lista entera.
 *
 * Datos «E2E AZ», creados y borrados acá. Sin IA.
 *   E2E_BASE=http://localhost:3410 npx playwright test e2e/eqf1-lo-que-axe-no-mira.spec.ts
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { loQueAxeNoMira } from './aa-ayudas'
import { contenido, sqlDeStaging } from './ayudas'
import { alumnaConCuenta, BASE, crearGrupoConTarea, HAY_STAGING, invitadoEnElGrupo, limpiar, MOTIVO_SIN_STAGING, saltearPrimeraVez, TEMAS, type Grupo } from './az-ayudas'

test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.use({ baseURL: BASE, trace: 'off' })

const SUFIJO = `${Date.now().toString(36)}eqf1`
const TITULO = `E2E AZ Todos los tipos ${SUFIJO}`
let sql: Awaited<ReturnType<typeof sqlDeStaging>>
let grupo: Grupo
let page: Page
const ids: string[] = []
const contextos: BrowserContext[] = []

const base = (n: number) => ({ id: `eqf1-${n}-${SUFIJO}`, topic: 't1', topicName: TEMAS.bien, explanation: 'La explicación de la pregunta.' })
const TIPOS = [
  { ...base(1), type: 'multiple_response', question: 'Marcá lo que una planta necesita para fabricar su alimento.', options: ['Luz del sol, que entra por las hojas', 'Agua, que sube por el tallo', 'Plástico molido'], correctAnswers: [0, 1] },
  { ...base(2), type: 'matching', question: 'Uní cada parte con lo que hace.', pairs: [{ left: 'Raíz', right: 'Absorbe el agua y las sales minerales del suelo' }, { left: 'Hoja', right: 'Capta la luz y hace la fotosíntesis' }], distractors: ['Guarda el polen'] },
  { ...base(3), type: 'ordering', question: 'Ordená de la más antigua a la más reciente.', items: ['Paleolítico', 'Neolítico', 'Edad de los metales'] },
  { ...base(4), type: 'gapselect', question: 'Completá el texto.', text: 'Si sube el [[1]], baja la [[2]] demandada.', choices: ['precio', 'cantidad'] },
  { ...base(5), type: 'ddwtos', question: 'Poné cada palabra en su hueco.', text: 'El agua se [[1]] con el calor y se [[2]] en las nubes.', choices: ['evapora', 'condensa'] },
  { ...base(6), type: 'numeric', question: 'Escribí como número decimal: $\\frac{7}{2}$', correctAnswer: 3.5 },
  { ...base(7), type: 'essay', question: 'Explicá con tus palabras por qué conviene cubrir la tierra.', rubrica: [{ criterio: 'Menciona la humedad' }] },
]

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000)
  sql = await sqlDeStaging()
  grupo = await crearGrupoConTarea(browser, sql, SUFIJO)
  contextos.push(grupo.docente)
  const [{ teacher_program_id: programaId }] = (await sql`SELECT teacher_program_id FROM classrooms WHERE id = ${grupo.grupoId}`) as { teacher_program_id: number }[]
  const quiz = await grupo.docente.request.post('/api/teacher/quizzes', {
    data: { teacherProgramId: programaId, title: TITULO, subjectName: grupo.materia, mode: 'practico', status: 'saved', selectedTopics: [{ id: 't1', name: TEMAS.bien }], questionCount: TIPOS.length, questions: TIPOS },
  })
  expect(quiz.ok(), await quiz.text()).toBe(true)
  const mandada = await grupo.docente.request.post(`/api/teacher/classrooms/${grupo.grupoId}/assignments`, { data: { teacherQuizId: (await quiz.json()).quiz.id } })
  expect(mandada.ok(), await mandada.text()).toBe(true)
  const alumna = await alumnaConCuenta(browser, sql, SUFIJO, 'Lucía', grupo.codigo)
  ids.push(alumna.id)
  contextos.push(alumna.contexto)
  page = await alumna.contexto.newPage()
  await page.goto('/aulas')
  await saltearPrimeraVez(page)
})
test.afterAll(async () => {
  await limpiar(sql, grupo?.docenteId ?? `stg-az-docente-${SUFIJO}`, ids, contextos)
})

test('la auditoría encuentra lo que tiene que encontrar', async ({ browser }) => {
  const rota = await (await browser.newContext()).newPage()
  await rota.setContent(`<body style="margin:0"><button style="width:500px">Ancho</button>
    <p style="height:20px;width:200px;overflow:hidden;line-height:20px;font-size:14px;margin:0">Un renglón que entra justo acá</p>
    <button style="width:14px;height:14px;padding:0" aria-label="Chico A"></button><button style="width:14px;height:14px;padding:0" aria-label="Chico B"></button>
    <button style="position:absolute;left:0;top:590px;height:30px">Tapado</button><div style="position:fixed;inset:auto 0 0;height:80px;background:#ccc"></div></body>`)
  const todo = (await loQueAxeNoMira(rota, 'rota')).join('\n')
  for (const algo of [/320 px · .*Ancho/, /texto espaciado · se corta .*Un renglón/, /dónde tocar · «Chico A» mide 14×14/, /foco tapado · «Tapado» .*, con Tab/]) expect(todo).toMatch(algo)
  await rota.context().close()
})

test('las pantallas del alumno', async () => {
  test.setTimeout(300_000)
  const problemas: string[] = []
  const PANTALLAS: [string, () => ReturnType<Page['getByText']>][] = [
    ['/aulas', () => contenido(page).getByText(TITULO)],
    ['/practicar', () => contenido(page).getByText(TEMAS.bien)],
    ['/history', () => contenido(page).getByRole('heading')],
    ['/tips', () => contenido(page).getByRole('heading')],
    ['/cuenta', () => contenido(page).locator('[data-cuenta-borrar]')],
  ]
  for (const [ruta, listo] of PANTALLAS) {
    await page.goto(ruta)
    await expect(listo().first()).toBeVisible({ timeout: 60_000 })
    problemas.push(...(await loQueAxeNoMira(page, ruta)))
  }
  expect(problemas).toEqual([])
})

test('la tarea: cada tipo de pregunta y los resultados', async () => {
  test.setTimeout(400_000)
  const problemas: string[] = []
  // El ensayo y la explicación piden IA: cortados.
  await page.route(/\/api\/(explain-error|quiz\/grade-)/, (r) => r.abort())
  await page.goto('/aulas')
  await contenido(page).getByRole('listitem').filter({ hasText: TITULO }).first().getByRole('button', { name: /^Empezar tarea(:|$)/ }).click()
  const capa = page.getByRole('dialog', { name: /cuestionario/i }).first()
  const principal = capa.locator('main')
  const barra = capa.locator('[data-quiz-action-bar]')
  for (const [i, q] of TIPOS.entries()) {
    await expect(principal.getByText(q.question.slice(0, 18)).first(), `pregunta ${i + 1}`).toBeVisible({ timeout: 60_000 })
    problemas.push(...(await loQueAxeNoMira(page, q.type)))
    if (q.type === 'multiple_response') await principal.getByRole('checkbox').first().click()
    if (q.type === 'numeric') await principal.locator('input[type="text"]').fill('2')
    if (q.type === 'essay') await principal.locator('textarea').fill('Tapan la tierra y el sol evapora menos agua.')
    if (q.type === 'ddwtos') {
      for (const [h, palabra] of ['condensa', 'evapora'].entries()) {
        await principal.getByRole('button', { name: palabra, exact: true }).click()
        await principal.getByRole('button', { name: `Hueco ${h + 1}: vacío` }).click()
      }
    }
    for (const lista of await principal.getByRole('combobox').all()) {
      await lista.selectOption({ index: 1 })
    }
    await barra.getByRole('button', { name: /^Verificar/ }).click()
    const seguir = barra.getByRole('button', { name: /^(Siguiente|Ver resultados)$/ })
    await expect(seguir).toBeVisible({ timeout: 60_000 })
    problemas.push(...(await loQueAxeNoMira(page, `${q.type}, verificada`)))
    await seguir.click()
  }
  await expect(principal.locator('textarea')).toHaveCount(0, { timeout: 60_000 })
  await expect(page.getByText('Guardado', { exact: true })).toBeVisible({ timeout: 60_000 })
  problemas.push(...(await loQueAxeNoMira(page, 'resultados')))
  expect(problemas).toEqual([])
})

test('EQF3 · quien entra sin cuenta: el link, sus tareas y la práctica', async ({ browser }) => {
  test.setTimeout(300_000)
  const problemas: string[] = []
  const nuevo = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 640 } })
  contextos.push(nuevo)
  const entrada = await nuevo.newPage()
  for (const [ruta, etiqueta] of [[`/aula/${grupo.codigo}`, 'el link del grupo'], ['/sign-in', 'entrar'], ['/', 'la portada'], ['/probar', 'probar'], ['/preparar', 'preparar']] as const) {
    await entrada.goto(ruta)
    await expect(entrada.getByRole('heading').first()).toBeVisible({ timeout: 60_000 })
    problemas.push(...(await loQueAxeNoMira(entrada, etiqueta)))
  }
  const invitado = await invitadoEnElGrupo(browser, grupo.codigo, 'Bruno')
  ids.push(invitado.id)
  contextos.push(invitado.contexto)
  const suya = await invitado.contexto.newPage()
  for (const ruta of ['/aulas', '/practicar', '/history']) {
    await suya.goto(ruta)
    if (ruta === '/aulas') await saltearPrimeraVez(suya)
    await expect(contenido(suya).getByRole('heading').first()).toBeVisible({ timeout: 60_000 })
    problemas.push(...(await loQueAxeNoMira(suya, `sin cuenta, ${ruta}`)))
  }
  expect(problemas).toEqual([])
})
