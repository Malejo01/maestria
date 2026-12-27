/**
 * EQC2.1 · Cuánto tarda y cuánto baja un alumno en un celular lento: Mis tareas → la primera pregunta → los resultados.
 *
 * Mide contra un BUILD de producción servido contra staging, a 390 px, CPU 4× y «Fast 3G» (los perfiles de scripts/qa/lib/vitales.mjs).
 * Los datos los siembra por el servidor de desarrollo (E2E_BASE), que también firma la sesión: el build no tiene ingreso de desarrollo.
 * No usa IA: la tarea se corrige sin ella y la explicación está cortada. Datos `eqc-d-`; el afterAll borra por id lo que creó.
 *
 *   node scripts/qa/prod-contra-staging.mjs --puerto=3500 --sin-ia
 *   E2E_BASE=http://localhost:3400 EQC2_BUILD=http://localhost:3500 npx playwright test e2e/eqc2-rendimiento-del-alumno.spec.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, test, type Browser, type CDPSession, type Page } from '@playwright/test'
import { entrarConId, sqlDeStaging } from './ayudas'
import { crearDocente, sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'
import { carpetaDeCapturas } from './capturas'
import { PANTALLA, REDES } from '../scripts/qa/lib/vitales.mjs'

const BUILD = process.env.EQC2_BUILD ?? ''
const VECES = Number(process.env.EQC2_VECES ?? 2)
const suf = Date.now().toString(36)
const docenteId = `eqc-d-doc-${suf}`
const alumnaId = `eqc-d-alu-${suf}`
let programaId: number | null = null
let titulo = ''

const PREGUNTAS = [1, 2, 3].map((n) => ({
  id: `eqc-d-q${n}-${suf}`,
  topic: 't1',
  topicName: 'Fracciones',
  type: 'multiple_choice',
  question: `¿Cuánto es $\\frac{1}{2} + \\frac{${n}}{4}$?`,
  options: [`$\\frac{${n + 2}}{4}$`, `$\\frac{${n + 1}}{6}$`, `$\\frac{${n}}{8}$`, `$\\frac{${n + 5}}{4}$`],
  correctAnswer: 0,
  explanation: 'Se pasa todo a cuartos y se suman los numeradores.',
}))

test.skip(!BUILD, 'Falta EQC2_BUILD: la dirección del build de producción contra staging')

test.beforeAll(async ({ browser }) => {
  const sql = await sqlDeStaging()
  await crearDocente(sql, { id: docenteId, nombre: 'eqc-d Docente Prueba', modalidad: 'curso', planPago: true, nivelPlan: 3 })
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES (${alumnaId}, ${`${alumnaId}@staging.invalid`}, 'eqc-d Alumna Prueba', 'ALUMNO', true, NOW(), NOW())`
  const contexto = await browser.newContext({ baseURL: BASE })
  const page = await contexto.newPage()
  await entrarConId(page, docenteId)
  const temas = [{ id: 't1', name: 'Fracciones' }]
  const pedir = async (ruta: string, data: object) => {
    const r = await page.request.post(ruta, { data, timeout: 90_000 })
    expect(r.ok(), `${ruta}: ${await r.text()}`).toBe(true)
    return r.json()
  }
  programaId = (await pedir('/api/teacher/programs', {
    subjectName: `eqc-d Matemática ${suf}`,
    units: [{ id: 'u1', name: 'Unidad 1', topics: temas }],
    pedagogyProfile: { level: 'Secundario', degree: 'Secundaria', academicYear: '1er Año', complexity: 'media', assessmentStyle: 'Ejercicios', methodology: 'Práctica guiada.' },
    nivel: 'Secundario',
    grado: '1er Año',
    createdFrom: 'manual',
  })).program.id
  const { classroom } = await pedir('/api/teacher/classrooms', { teacherProgramId: programaId, name: `eqc-d Grupo ${suf}` })
  titulo = `eqc-d Tarea ${suf}`
  const { quiz } = await pedir('/api/teacher/quizzes', {
    teacherProgramId: programaId, title: titulo, subjectName: `eqc-d Matemática ${suf}`, mode: 'practico', status: 'saved', selectedTopics: temas, questionCount: PREGUNTAS.length, questions: PREGUNTAS,
  })
  await pedir(`/api/teacher/classrooms/${classroom.id}/assignments`, { teacherQuizId: quiz.id, maxAttempts: null })
  await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status, joined_at, updated_at) VALUES (${classroom.id}, ${alumnaId}, 'eqc-d Alumna Prueba', true, 'active', NOW(), NOW())`
  await contexto.close()
})

test.afterAll(async () => {
  if (!BUILD) return
  const sql = await sqlDeStaging()
  await sql`DELETE FROM student_misconceptions WHERE user_id = ${alumnaId}`
  await sql`DELETE FROM quiz_attempts WHERE user_id = ${alumnaId}`
  if (programaId) await sql`DELETE FROM teacher_programs WHERE id = ${programaId} AND user_id = ${docenteId}`
  await sql`DELETE FROM users WHERE id IN (${alumnaId}, ${docenteId})`
})

/** Lo que baja, por tipo, desde el último corte. */
function contarRed(cdp: CDPSession) {
  const tipos = new Map<string, { tipo: string; url: string }>()
  let filas: { tipo: string; kb: number; url: string }[] = []
  cdp.on('Network.responseReceived', (e) => tipos.set(e.requestId, { tipo: e.type, url: e.response.url }))
  cdp.on('Network.loadingFinished', (e) => {
    const t = tipos.get(e.requestId)
    if (t) filas.push({ tipo: t.tipo, kb: e.encodedDataLength / 1024, url: t.url })
  })
  return () => {
    const kb: Record<string, number> = {}
    for (const f of filas) kb[f.tipo] = Math.round((kb[f.tipo] ?? 0) + f.kb)
    const api = filas.filter((f) => /\/api\//.test(f.url)).map((f) => new URL(f.url).pathname.replace(/\d+/g, 'N'))
    const pesados = [...filas].sort((a, b) => b.kb - a.kb).slice(0, 5).map((f) => `${Math.round(f.kb)} KB ${new URL(f.url).pathname.slice(-60)}`)
    const total = Math.round(filas.reduce((s, f) => s + f.kb, 0))
    filas = []
    return { total, kb, api, pesados }
  }
}

/** `respondeMs`: desde que se pide la página hasta que el botón, que ya se ve, responde a un toque (antes de hidratar, el toque se pierde). */
interface Medida { ms: number; respondeMs?: number; cls: number; tbt: number; red: ReturnType<ReturnType<typeof contarRed>> }

async function corrida(browser: Browser) {
  const contexto = await browser.newContext({ ...PANTALLA, baseURL: BUILD, locale: 'es-AR' })
  const pasos: Record<string, Medida> = {}
  try {
    await sinPrimeraVez(contexto)
    // La sesión se firma en el servidor de desarrollo; la cookie vale para `localhost` en cualquier puerto.
    const ingreso = await contexto.newPage()
    const { csrfToken } = await (await ingreso.request.get(`${BASE}/api/auth/csrf`)).json()
    expect((await ingreso.request.post(`${BASE}/api/auth/callback/dev`, { form: { csrfToken, userId: alumnaId, callbackUrl: '/' } })).ok()).toBe(true)
    await ingreso.close()

    const page: Page = await contexto.newPage()
    await page.route('**/api/explain-error', (ruta) => ruta.abort())
    const cdp = await contexto.newCDPSession(page)
    await cdp.send('Network.enable')
    await cdp.send('Network.emulateNetworkConditions', { offline: false, ...REDES['3g-rapida'] })
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    const red = contarRed(cdp)
    await page.addInitScript(() => {
      const m = { cls: 0, tbt: 0 }
      Object.assign(window, { __m: m })
      new PerformanceObserver((l) => { for (const e of l.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!e.hadRecentInput) m.cls += e.value }).observe({ type: 'layout-shift', buffered: true })
      new PerformanceObserver((l) => { for (const e of l.getEntries()) m.tbt += Math.max(0, e.duration - 50) }).observe({ type: 'longtask', buffered: true })
    })
    let sinEspera = false
    const medir = async (nombre: string, accion: () => Promise<unknown>, listo: () => Promise<unknown>) => {
      const antes = await page.evaluate(() => ({ ...(window as unknown as { __m?: { cls: number; tbt: number } }).__m })).catch(() => ({}) as { cls?: number; tbt?: number })
      red()
      const t = Date.now()
      await accion()
      await listo()
      const ms = Date.now() - t
      if (!sinEspera) await page.waitForTimeout(1500)
      const ahora = await page.evaluate(() => (window as unknown as { __m: { cls: number; tbt: number } }).__m)
      const mismaPagina = nombre !== 'mis-tareas'
      pasos[nombre] = {
        ms,
        cls: Math.round((ahora.cls - (mismaPagina ? antes.cls ?? 0 : 0)) * 1000) / 1000,
        tbt: Math.round(ahora.tbt - (mismaPagina ? antes.tbt ?? 0 : 0)),
        red: red(),
      }
    }
    const barra = page.getByRole('dialog').locator('[data-quiz-action-bar]')
    const opcion = page.getByRole('radio').first()
    const empezar = page.getByRole('button', { name: /^(Empezar tarea|Hacer otro intento)(:|$)/ }).first()
    // Sin la pausa: lo que sigue es saber cuándo responde el botón.
    sinEspera = true
    await medir('mis-tareas', () => page.goto('/aulas', { waitUntil: 'commit' }), () => expect(empezar).toBeEnabled({ timeout: 60_000 }))
    await empezar.evaluate((b) => new Promise<void>((ya) => {
      const mirar = () => (Object.keys(b).some((k) => k.startsWith('__reactProps$')) ? ya() : setTimeout(mirar, 20))
      mirar()
    }))
    pasos['mis-tareas'].respondeMs = Math.round(await page.evaluate(() => performance.now()))
    await page.waitForTimeout(1500)
    sinEspera = false
    await medir('primera-pregunta', () => empezar.tap(), () => expect(opcion).toBeVisible({ timeout: 60_000 }))
    for (let i = 0; i < PREGUNTAS.length; i++) {
      const ultima = i === PREGUNTAS.length - 1
      const seguir = barra.getByRole('button', { name: /^(Siguiente|Ver resultados)$/ })
      await opcion.tap()
      const verificar = barra.getByRole('button', { name: /^Verificar/ })
      if (i === 0) await medir('verificar', () => verificar.tap(), () => expect(seguir).toBeEnabled({ timeout: 60_000 }))
      else {
        await verificar.tap()
        await expect(seguir).toBeEnabled({ timeout: 60_000 })
      }
      if (ultima) await medir('resultados', () => seguir.tap(), () => expect(page.getByRole('dialog').locator('header h1')).toBeVisible({ timeout: 60_000 }))
      else {
        await seguir.tap()
        await expect(verificar).toBeVisible()
      }
    }
  } finally {
    await contexto.close()
  }
  return pasos
}

test('Mis tareas, la primera pregunta y los resultados, en un celular lento', async ({ browser }) => {
  test.setTimeout(120_000 * VECES)
  const corridas: Awaited<ReturnType<typeof corrida>>[] = []
  for (let i = 0; i < VECES; i++) corridas.push(await corrida(browser))
  for (const [paso, m] of Object.entries(corridas[0])) {
    console.log(`${paso}: ${corridas.map((c) => `${c[paso].ms} ms`).join(' · ')} ${m.respondeMs ? ` · responde a los ${corridas.map((c) => c[paso].respondeMs).join(' y ')} ms` : ''} · CLS ${m.cls} · TBT ${m.tbt} ms · ${m.red.total} KB ${JSON.stringify(m.red.kb)}`)
    console.log(`   API: ${m.red.api.join(', ') || '—'}\n   ${m.red.pesados.join('\n   ')}`)
  }
  const carpeta = carpetaDeCapturas('eqc2')
  mkdirSync(carpeta, { recursive: true })
  writeFileSync(`${carpeta}/medidas.json`, JSON.stringify(corridas, null, 2))
  for (const c of corridas) for (const [paso, m] of Object.entries(c)) expect.soft(m.cls, `CLS de ${paso}`).toBeLessThan(0.1)
})
