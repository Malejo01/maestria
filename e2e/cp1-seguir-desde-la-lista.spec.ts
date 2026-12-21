import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { armarBorrador, claveDeBorrador, serializarBorrador } from '../lib/borrador-cuestionario'
import { AUTODIDACTA, CUESTIONARIO_EMPEZADO } from '../lib/textos'
import type { Answer, QuizConfig } from '../lib/types'
import { entrarConId, preguntasSimuladas, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'

/**
 * CP1 · «Seguir donde estaba» desde la lista de materias (docs/tandas/tanda-cp-2026-12-21.md). Sin IA.
 *
 * Una alumna con 2 materias con resultados y sin práctica hoy. En el `localStorage` (con `addInitScript`) hay un cuestionario
 * `materia-<id1>` de 2 de 5. En `/autodidacta`: la tarjeta 1 dice «Seguir donde estaba» y la 2 «Practicar hoy»; tocarlo abre la
 * materia con la capa «Tenés un cuestionario empezado». A 390 y 1280, en claro y en oscuro: CLS de la lista menor a 0,01, axe sin
 * serious ni critical, y ni `generate-quiz` ni `trabajo-practico` ni `grade-short-answer` ni `parse-program` se llaman.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/cp1-seguir-desde-la-lista.spec.ts --workers=1
 */
const SUFIJO = Date.now().toString(36)
const ALUMNO_ID = `stg-cp1-alumno-${SUFIJO}`
const UNIDADES = [{ name: 'Unidad 1', topics: [{ name: 'Tema A' }, { name: 'Tema B' }] }]
const TAMANOS = [
  { ancho: 390, alto: 844 },
  { ancho: 1280, alto: 800 },
]

test.use({ locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let contexto: BrowserContext
let page: Page
let materia1 = 0
let materia2 = 0
const cuenta = { generar: 0, trabajo: 0, corregir: 0, leerPrograma: 0 }

/** El cuestionario de la materia 1: 5 preguntas del fixture, 2 respondidas. */
function borradorDe(materiaId: number): string {
  const questions = preguntasSimuladas(5) as unknown as Parameters<typeof armarBorrador>[0]['questions']
  const config = {
    subject: `autodidacta-${materiaId}`,
    subjectName: 'Materia CP1',
    topics: [{ id: 't1', name: 'Tema A' }],
    mode: 'practico',
    questionCount: 5,
    autodidacta: { programId: materiaId, tipo: 'practica' },
  } as unknown as QuizConfig
  const answers = questions.slice(0, 2).map((q) => ({
    type: 'multiple_choice', questionId: q.id, questionText: q.question, isCorrect: true, topic: 'e2e', topicName: 'Tema de prueba',
    explanation: '', options: (q as { options: string[] }).options, selectedAnswer: 0, correctAnswer: 0,
  })) as unknown as Answer[]
  const b = armarBorrador({ config, questions, answers, currentIndex: 2, startedAt: new Date().toISOString() }, { ahora: new Date() })!
  return serializarBorrador(b)
}

async function sinGravesNiCriticos(p: Page, donde: string) {
  await p.waitForTimeout(300)
  const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  const graves = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.impact} · ${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} ${n.html.slice(0, 160)}`).slice(0, 3).join(' | ')}`)
  expect(graves, `axe en ${donde}`).toEqual([])
}

test.beforeAll(async ({ browser }) => {
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ALUMNO_ID}, ${`${ALUMNO_ID}@staging.invalid`}, 'Alumna Prueba CP1', 'ALUMNO', true, NOW(), NOW())
  `
  contexto = await browser.newContext({ baseURL: BASE, viewport: TAMANOS[0] ? { width: TAMANOS[0].ancho, height: TAMANOS[0].alto } : undefined, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(contexto)
  page = await contexto.newPage()

  // Ninguna llamada a la IA: se atajan y se cuentan (tienen que dar 0).
  for (const [patron, clave] of [
    [/\/api\/generate-quiz/, 'generar'],
    [/\/api\/autodidacta\/\d+\/trabajo-practico/, 'trabajo'],
    [/\/api\/quiz\/grade-short-answer/, 'corregir'],
    [/\/api\/curriculum\/parse-program/, 'leerPrograma'],
  ] as const) {
    await page.route(patron, (ruta) => ruta.abort())
    page.on('request', (r) => {
      if (patron.test(new URL(r.url()).pathname)) cuenta[clave] += 1
    })
  }

  await entrarConId(page, ALUMNO_ID)
  const fecha = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10)
  const crear = async (nombre: string) => {
    const r = await page.request.post('/api/autodidacta/materias', { data: { nombre, fechaExamen: fecha, unidades: UNIDADES, area: 'ciencias_naturales' } })
    expect(r.ok(), await r.text()).toBe(true)
    return ((await r.json()) as { id: number }).id
  }
  materia1 = await crear(`E2E CP1 Uno · ${SUFIJO}`)
  materia2 = await crear(`E2E CP1 Dos · ${SUFIJO}`)
  // Con resultados y sin práctica hoy: un diagnóstico de ayer en cada una.
  const por = JSON.stringify([{ tema: 'Tema A', correctas: 0, total: 1 }, { tema: 'Tema B', correctas: 0, total: 1 }])
  for (const id of [materia1, materia2]) {
    await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${ALUMNO_ID}, ${id}, 'diagnostico', ${por}::jsonb, NOW() - INTERVAL '1 day')`
  }
  await contexto.addInitScript(
    ({ clave, valor }) => {
      window.localStorage.setItem(clave, valor)
      // CLS: lo que se movió dentro de la lista de materias, desde la carga.
      const w = window as unknown as { __clsLista: number }
      w.__clsLista = 0
      new PerformanceObserver((lista) => {
        for (const e of lista.getEntries() as unknown as { hadRecentInput: boolean; value: number; sources?: { node?: Node | null }[] }[]) {
          if (e.hadRecentInput) continue
          const enLaLista = (e.sources ?? []).some((s) => {
            const el = s.node instanceof Element ? s.node : s.node?.parentElement
            return Boolean(el?.closest('[data-materia], #mis-materias, ul[role="list"]'))
          })
          if (enLaLista) w.__clsLista += e.value
        }
      }).observe({ type: 'layout-shift', buffered: true })
    },
    { clave: claveDeBorrador(ALUMNO_ID, `materia-${materia1}`), valor: borradorDe(materia1) },
  )
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  await contexto?.close().catch(() => {})
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNO_ID}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ${ALUMNO_ID}`.catch(() => {})
})

for (const { ancho, alto } of TAMANOS) {
  test(`a ${ancho}: la tarjeta con lo empezado dice «Seguir donde estaba», la otra «Practicar hoy», sin saltos y accesible`, async () => {
    test.setTimeout(180_000)
    await page.setViewportSize({ width: ancho, height: alto })
    await page.goto('/autodidacta')
    const tarjeta1 = page.locator(`[data-materia="${materia1}"]`)
    const tarjeta2 = page.locator(`[data-materia="${materia2}"]`)
    await expect(tarjeta1).toBeVisible({ timeout: 60_000 })
    const seguir = tarjeta1.getByRole('link', { name: new RegExp(`^${AUTODIDACTA.lista.seguir}: .*\\(${CUESTIONARIO_EMPEZADO.progreso(2, 5)}\\)$`) })
    await expect(seguir).toBeVisible({ timeout: 30_000 })
    await expect(seguir).toHaveText(AUTODIDACTA.lista.seguir)
    await expect(seguir).toHaveAttribute('href', `/autodidacta/${materia1}`)
    await expect(tarjeta1.getByRole('link', { name: AUTODIDACTA.lista.practicarHoy })).toHaveCount(0)
    await expect(tarjeta2.getByRole('link', { name: AUTODIDACTA.lista.practicarHoy })).toBeVisible()
    await expect(tarjeta2.getByText(AUTODIDACTA.lista.seguir)).toHaveCount(0)
    expect((await seguir.boundingBox())!.height).toBeGreaterThanOrEqual(44)

    // CLS: un segundo más después de hidratar.
    await page.waitForTimeout(1_000)
    const cls = await page.evaluate(() => (window as unknown as { __clsLista: number }).__clsLista)
    expect(cls, 'CLS de la lista').toBeLessThan(0.01)

    await sinGravesNiCriticos(page, `${ancho}, en claro`)
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.evaluate(() => localStorage.setItem('maestria-tema', 'oscuro'))
    await sinGravesNiCriticos(page, `${ancho}, en oscuro`)
    await page.evaluate(() => localStorage.setItem('maestria-tema', 'claro'))
    await page.emulateMedia({ colorScheme: 'light' })
  })
}

test('tocarlo abre la materia con la capa «Tenés un cuestionario empezado», sin llamar a la IA', async () => {
  test.setTimeout(120_000)
  await page.setViewportSize({ width: TAMANOS[0].ancho, height: TAMANOS[0].alto })
  await page.goto('/autodidacta')
  await page.locator(`[data-materia="${materia1}"]`).getByRole('link', { name: new RegExp(`^${AUTODIDACTA.lista.seguir}`) }).click()
  await expect(page).toHaveURL(new RegExp(`/autodidacta/${materia1}$`))
  const capa = page.getByRole('dialog', { name: CUESTIONARIO_EMPEZADO.titulo })
  await expect(capa).toBeVisible({ timeout: 60_000 })
  await expect(capa.getByText(CUESTIONARIO_EMPEZADO.progreso(2, 5))).toBeVisible()
  // Un rato más: ninguna llamada a la IA salió (la señal positiva, la capa, ya pasó).
  await page.waitForTimeout(1_500)
  expect(cuenta).toEqual({ generar: 0, trabajo: 0, corregir: 0, leerPrograma: 0 })
})
