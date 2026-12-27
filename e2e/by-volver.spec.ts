import { mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, marca, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { AUTODIDACTA, AVISOS_ALUMNO, REPASO } from '../lib/textos'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'

/**
 * BY · Que el alumno llegue solo a practicar y vuelva (docs/tandas/tanda-by-2026-12-20.md). Sin IA: nada se genera.
 *
 *   BY2  una materia personal con 2 prácticas y SIN diagnóstico muestra lo de hoy (a 3 días, la semana del final), la grilla «Lo que ya sabés / reforzar»,
 *        el plan, el progreso por unidad y la tarjeta opcional «Hacer el diagnóstico»; un solo «Practicá lo que quieras».
 *   BY3  «Repasar hoy» arriba de «Mis materias» en /autodidacta (si hay preguntas para repasar).
 *   BY4  la campanita dice «{materia}: faltan 3 días» (examen dentro de 3 días en el calendario de Argentina; desde las 9 h).
 *
 * Datos «stg-by-…» / @staging.invalid, 390 × 844, borrados al final. Hace falta `npm run dev:staging`.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/by-volver.spec.ts --workers=1
 */
const VIEWPORT = { width: 390, height: 844 }
const DIR = carpetaDeCapturas('by-e2e')
const SUFIJO = Date.now().toString(36)
const ALUMNO_ID = `stg-by-alumno-${SUFIJO}`
const MATERIA = `E2E BY · Biología ${marca()}`
const PREGUNTA = `E2E BY: ¿qué organela produce energía en la célula? (${SUFIJO})`
const UNIDADES = [
  { name: 'Unidad 1: La célula', topics: [{ name: 'Estructura de la célula' }, { name: 'Membrana y transporte' }, { name: 'Organelas' }] },
  { name: 'Unidad 2: Genética', topics: [{ name: 'ADN y genes' }, { name: 'Herencia mendeliana' }, { name: 'Mutaciones' }] },
]

test.use({ viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let contexto: BrowserContext
let page: Page
let materiaId = 0
let sembroRepaso = false
let motivoSinRepaso = ''

/** El calendario de Argentina: «yyyy-mm-dd» de hoy + `dias`, y la hora actual allá. */
function argentina(dias = 0): { fecha: string; hora: number } {
  const ahora = new Date(Date.now() + dias * 86_400_000)
  const fecha = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora)
  const hora = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', hour12: false }).format(new Date()))
  return { fecha, hora }
}

test.beforeAll(async ({ browser }) => {
  mkdirSync(DIR, { recursive: true })
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ALUMNO_ID}, ${`${ALUMNO_ID}@staging.invalid`}, 'Alumno Prueba BY', 'ALUMNO', true, NOW(), NOW())
  `
  contexto = await browser.newContext({ baseURL: BASE, viewport: VIEWPORT, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(contexto)
  page = await contexto.newPage()
  await entrarConId(page, ALUMNO_ID)

  // La materia por la misma API que usa la pantalla (sin IA); la fecha se fija por SQL a 3 días, calendario de Argentina.
  const creada = await page.request.post('/api/autodidacta/materias', { data: { nombre: MATERIA, fechaExamen: argentina(30).fecha, unidades: UNIDADES, area: 'ciencias_naturales' } })
  expect(creada.ok(), await creada.text()).toBe(true)
  materiaId = ((await creada.json()) as { id: number }).id
  await sql`UPDATE teacher_programs SET fecha_examen = ${argentina(3).fecha}::date WHERE id = ${materiaId} AND user_id = ${ALUMNO_ID}`

  // Dos prácticas, ningún diagnóstico: una flojea en «Organelas», la otra en «ADN y genes».
  const por = (a: [string, number, number][]) => JSON.stringify(a.map(([tema, correctas, total]) => ({ tema, correctas, total })))
  await sql`
    INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES
      (${ALUMNO_ID}, ${materiaId}, 'practica', ${por([['Estructura de la célula', 3, 3], ['Organelas', 0, 2]])}::jsonb, NOW() - INTERVAL '2 days'),
      (${ALUMNO_ID}, ${materiaId}, 'practica', ${por([['Estructura de la célula', 2, 2], ['ADN y genes', 0, 2]])}::jsonb, NOW() - INTERVAL '1 day')
  `

  // BY3: una pregunta errada hace 10 días, de esta materia (el repaso la trae). Lo que lee /api/student/repaso: quiz_answers del alumno.
  try {
    const [intento] = (await sql`
      INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at)
      VALUES (${ALUMNO_ID}, ${MATERIA}, 'practico', ARRAY['Organelas'], 1, 0, 1, 0, false, NOW() - INTERVAL '10 days')
      RETURNING id
    `) as { id: number }[]
    await sql`
      INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, is_correct, explanation, topic_name, created_at)
      VALUES (${intento.id}, 0, ${`by-${SUFIJO}`}, ${PREGUNTA}, 'multiple_choice', ${JSON.stringify(['Núcleo', 'Mitocondria', 'Ribosoma', 'Vacuola'])}, 0, 1, false, 'La mitocondria produce la energía.', 'Organelas', NOW() - INTERVAL '10 days')
    `
    sembroRepaso = true
  } catch (error) {
    motivoSinRepaso = String(error).slice(0, 200)
  }
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await contexto?.close().catch(() => {})
  await sql`DELETE FROM quiz_answers WHERE quiz_attempt_id IN (SELECT id FROM quiz_attempts WHERE user_id = ${ALUMNO_ID})`.catch(() => {})
  await sql`DELETE FROM quiz_attempts WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ${ALUMNO_ID}`.catch(() => {})
})

test('BY2 · prácticas sin diagnóstico: se ve la semana del final, la grilla, el plan y el progreso, y el diagnóstico es opcional', async () => {
  test.setTimeout(120_000)
  await page.goto(`/autodidacta/${materiaId}`)
  await expect(page.getByRole('heading', { name: MATERIA, level: 1 })).toBeVisible({ timeout: 60_000 })

  // L20-a (C408): a 3 días del examen y con prácticas gratis, el día de hoy lo dice la caja de la semana del final; «Para hoy»
  // no se dibuja porque solo repetiría los temas que la caja manda a repasar.
  const semana = contenido(page).locator('[data-semana-del-final]')
  await expect(semana, 'la semana del final').toBeVisible()
  await expect(semana.getByRole('button', { name: AUTODIDACTA.semanaDelFinal.repasarLoFlojo, exact: true })).toBeEnabled()
  await expect(contenido(page).locator('[data-para-hoy]'), '«Para hoy» no repite la caja').toHaveCount(0)
  await expect(page.getByRole('heading', { name: AUTODIDACTA.loQueSabes }), 'la grilla: lo que ya sabés').toBeVisible()
  await expect(page.getByRole('heading', { name: AUTODIDACTA.loQueReforzar }), 'la grilla: lo que hay que reforzar').toBeVisible()
  await expect(page.getByText('Organelas').first(), 'un tema flojo aparece en la grilla').toBeVisible()
  await expect(page.getByRole('heading', { name: AUTODIDACTA.plan }), 'el plan hasta el examen').toBeVisible()
  await expect(contenido(page).locator('[data-progreso-unidades]'), 'el progreso por unidad').toBeVisible()
  await expect(page.getByRole('button', { name: AUTODIDACTA.hacerDiagnostico }), 'el diagnóstico, como tarjeta opcional').toBeVisible()
  await expect(contenido(page).locator('[data-practicar-a-medida]'), 'un solo «Practicá lo que quieras»').toHaveCount(1)

  await page.screenshot({ path: `${DIR}/01-by2-materia-sin-diagnostico-390.png`, fullPage: true })
})

test('BY3 · «Repasar hoy» arriba de «Mis materias» en /autodidacta', async () => {
  test.setTimeout(120_000)
  test.skip(!sembroRepaso, `no se pudo sembrar la pregunta del repaso: ${motivoSinRepaso}`)
  const api = await page.request.get('/api/student/repaso')
  const { preguntas } = (await api.json()) as { preguntas: { question: string }[] }
  expect(preguntas.map((p) => p.question), 'la API del repaso trae la pregunta sembrada').toContain(PREGUNTA)

  await page.goto('/autodidacta')
  const repaso = contenido(page).locator('[data-repasar-hoy]')
  await expect(repaso, '«Repasar hoy» se ve').toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('heading', { name: REPASO.titulo })).toBeVisible()
  const misMaterias = page.locator('#mis-materias')
  await expect(misMaterias).toBeVisible()
  const yRepaso = (await repaso.boundingBox())!.y
  const yMaterias = (await misMaterias.boundingBox())!.y
  expect(yRepaso, '«Repasar hoy» queda arriba de «Mis materias»').toBeLessThan(yMaterias)
  await page.screenshot({ path: `${DIR}/02-by3-repasar-hoy-arriba-390.png`, fullPage: true })
})

test('BY4 · la campanita avisa «{materia}: faltan 3 días»', async () => {
  test.setTimeout(120_000)
  test.skip(argentina().hora < 9, `son las ${argentina().hora} h en Argentina: el aviso sale desde las 9 h; correr de nuevo después`)
  // Contra la API primero (dice qué pasó si falla), y después la campanita como la ve la persona.
  const titulo = AVISOS_ALUMNO.examenCerca(3, MATERIA)
  const res = await page.request.get('/api/avisos')
  expect(res.ok(), await res.text()).toBe(true)
  expect(JSON.stringify(await res.json()), `/api/avisos trae «${titulo}»`).toContain(titulo)

  await page.goto('/autodidacta')
  const campanita = page.getByRole('banner').getByRole('button', { name: /^Avisos/ })
  await expect(campanita).toBeVisible({ timeout: 60_000 })
  await campanita.click()
  const aviso = page.getByText(titulo, { exact: true })
  await expect(aviso, 'el aviso de la cuenta regresiva').toBeVisible({ timeout: 30_000 })
  await expect(page.getByText(AVISOS_ALUMNO.detalleExamenCerca(3)).first()).toBeVisible()
  await page.screenshot({ path: `${DIR}/03-by4-campanita-faltan-3-dias-390.png` })

  // Lleva a la materia.
  await aviso.click()
  await page.waitForURL(new RegExp(`/autodidacta/${materiaId}(\\?|$)`), { timeout: 30_000 })
})
