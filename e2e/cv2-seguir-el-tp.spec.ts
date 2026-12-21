import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { TRABAJO_PRACTICO } from '../lib/textos'
import { armarBorradorDelTP, claveDelTP } from '../lib/borrador-del-trabajo-practico'
import { MINIMO_RESPUESTA } from '../lib/trabajo-practico'
import { entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE } from './base'

/**
 * CV2 · Seguir un trabajo práctico con Enter: ¿dónde queda el foco? (docs/tandas/tanda-cv-2026-12-21.md, docs/calidad/foco-al-seguir-el-tp-cv2-2026-12-21.md). Sin IA.
 *
 * La alumna vuelve a su materia, aparece la capa «¿Seguís con tu trabajo práctico?» (consigna 1 con texto, consigna 2 vacía), va con Tab
 * hasta «Seguir» y aprieta Enter. Se registra `document.activeElement` a los 0, 150, 300, 600 y 1000 ms. La afirmación final: a los 1000 ms
 * el foco está en el campo de la consigna 2 (la primera sin terminar).
 *
 * Cuatro combinaciones (390 y 1280, claro y oscuro), `CV2_VUELTAS` vueltas cada una (1 en la regresión, 10 para medir).
 * El modo oscuro es de verdad: `localStorage['maestria-tema']='oscuro'` antes de cargar, y se afirma `html[data-theme="oscuro"]`.
 * La ruta del trabajo práctico y `generate-quiz` se atajan y se cuentan: seguir no genera, tiene que dar 0.
 * La salida queda en `test-results/cv2-medicion.json`.
 *
 *   CV2_VUELTAS=10 E2E_BASE=http://localhost:3100 npx playwright test e2e/cv2-seguir-el-tp.spec.ts --workers=1
 *
 * Datos propios, prefijo `stg-cv2-`: una alumna con una materia. Todo se borra en el `afterAll`.
 */
const VUELTAS = Math.max(1, Number(process.env.CV2_VUELTAS ?? 1) || 1)
const SUFIJO = Date.now().toString(36)
const ALUMNA_ID = `stg-cv2-alumna-${SUFIJO}`
const T = TRABAJO_PRACTICO.empezado
const INSTANTES = [0, 150, 300, 600, 1000]
const COMBINACIONES = [
  { ancho: 390, alto: 844, tema: 'claro' },
  { ancho: 390, alto: 844, tema: 'oscuro' },
  { ancho: 1280, alto: 800, tema: 'claro' },
  { ancho: 1280, alto: 800, tema: 'oscuro' },
] as const

const CONSIGNAS = [1, 2].map((n) => ({
  id: `cv2-c${n}`,
  tema: n === 2 ? 'Tema B' : 'Tema A',
  tipo: 'explicar' as const,
  enunciado: `Consigna ficticia número ${n}: explicá el tema con tus palabras.`,
  guia: 'Guía ficticia',
  criterios: ['Define el concepto', 'Da un ejemplo'],
}))
const TEXTO_1 = 'a'.repeat(Math.max(MINIMO_RESPUESTA, 40))

interface Foco { tag: string; id: string; ariaLabel: string }
interface Vuelta { combinacion: string; vuelta: number; muestras: Record<string, Foco>; enElCampo: boolean }

const sqlPromesa = sqlDeStaging()
const medidas: Vuelta[] = []
const pedidosDeIA = { trabajoPractico: 0, generateQuiz: 0 }
let materiaId = 0
const contextos: BrowserContext[] = []

test.describe.configure({ mode: 'serial' })

const foco = (p: Page): Promise<Foco> =>
  p.evaluate(() => {
    const e = document.activeElement
    return { tag: e?.tagName ?? 'NONE', id: e?.id ?? '', ariaLabel: e?.getAttribute('aria-label') ?? '' }
  })

async function atajarIA(p: Page) {
  await p.route('**/api/autodidacta/*/trabajo-practico', (ruta) => {
    pedidosDeIA.trabajoPractico += 1
    return ruta.abort()
  })
  await p.route('**/api/generate-quiz', (ruta) => {
    pedidosDeIA.generateQuiz += 1
    return ruta.abort()
  })
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000)
  const sql = await sqlPromesa
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ALUMNA_ID}, ${`${ALUMNA_ID}@staging.invalid`}, 'Alumna Prueba CV2', 'ALUMNO', true, NOW(), NOW())
  `
  const ctx = await browser.newContext({ baseURL: BASE })
  contextos.push(ctx)
  await sinPrimeraVez(ctx)
  const p = await ctx.newPage()
  await entrarConId(p, ALUMNA_ID)
  const creada = await p.request.post('/api/autodidacta/materias', {
    data: {
      nombre: `E2E · CV2 ${SUFIJO}`,
      fechaExamen: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10),
      unidades: [{ name: 'Unidad 1', topics: [{ name: 'Tema A' }, { name: 'Tema B' }] }],
      area: 'ciencias_naturales',
    },
  })
  expect(creada.ok(), await creada.text()).toBe(true)
  materiaId = ((await creada.json()) as { id: number }).id
  await p.close()
})

test.afterAll(async () => {
  mkdirSync('test-results', { recursive: true })
  const resumen = COMBINACIONES.map((c) => {
    const nombre = `${c.ancho}-${c.tema}`
    const v = medidas.filter((m) => m.combinacion === nombre)
    return { combinacion: nombre, vueltas: v.length, enElCampo: v.filter((m) => m.enElCampo).length }
  })
  writeFileSync('test-results/cv2-medicion.json', JSON.stringify({ base: BASE, vueltasPedidas: VUELTAS, pedidosDeIA, resumen, medidas }, null, 2))
  for (const c of contextos) await c.close().catch(() => {})
  const sql = await sqlPromesa
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${ALUMNA_ID}`.catch(() => {})
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ${ALUMNA_ID}`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNA_ID}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ${ALUMNA_ID}`.catch(() => {})
})

for (const { ancho, alto, tema } of COMBINACIONES) {
  const nombre = `${ancho}-${tema}`
  test(`CV2 · seguir con Enter lleva el foco al campo de la consigna 2 · ${ancho} px, ${tema}`, async ({ browser }) => {
    test.setTimeout(60_000 + VUELTAS * 30_000)
    const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: alto }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
    contextos.push(ctx)
    await sinPrimeraVez(ctx)
    // El tema se fija antes de que cargue cualquier página.
    await ctx.addInitScript((t) => window.localStorage.setItem('maestria-tema', t), tema)
    const sesion = await ctx.newPage()
    await entrarConId(sesion, ALUMNA_ID)
    const { id: viewerId } = (await (await sesion.request.get('/api/student/viewer')).json()) as { id: string }
    await sesion.close()
    const borrador = armarBorradorDelTP(
      { programId: materiaId, temas: ['Tema A', 'Tema B'], consignas: CONSIGNAS, firma: 'firma-de-prueba-cv2', emitidoEn: Date.now(), textos: { 'cv2-c1': TEXTO_1 } },
      { ahora: new Date() },
    )
    const clave = claveDelTP(viewerId, materiaId)

    for (let vuelta = 1; vuelta <= VUELTAS; vuelta++) {
      const p = await ctx.newPage()
      await atajarIA(p)
      try {
        // El borrador se (re)siembra en cada vuelta antes de que cargue la app. Con addInitScript y un solo goto:
        // pasar antes por /aulas dejaba una navegación propia en curso y el goto siguiente daba ERR_ABORTED.
        await p.addInitScript(([k, v]) => window.localStorage.setItem(k, v), [clave, JSON.stringify(borrador)])
        await p.goto(`/autodidacta/${materiaId}`)
        if (tema === 'oscuro') await expect(p.locator('html')).toHaveAttribute('data-theme', 'oscuro')
        else await expect(p.locator('html')).not.toHaveAttribute('data-theme', 'oscuro')
        const capa = p.getByRole('dialog', { name: T.titulo })
        await expect(capa).toBeVisible({ timeout: 60_000 })
        await expect(capa).toBeFocused()
        // Tab hasta «Seguir» (el foco da la vuelta dentro de la capa).
        for (let i = 0; i < 6; i++) {
          if ((await p.evaluate(() => document.activeElement?.textContent?.trim() ?? '')) === T.seguir) break
          await p.keyboard.press('Tab')
        }
        expect(await p.evaluate(() => document.activeElement?.textContent?.trim()), 'el Tab no llegó a «Seguir»').toBe(T.seguir)
        await p.keyboard.press('Enter')
        const inicio = Date.now()
        const muestras: Record<string, Foco> = {}
        for (const ms of INSTANTES) {
          const falta = ms - (Date.now() - inicio)
          if (falta > 0) await p.waitForTimeout(falta)
          muestras[`${ms}ms`] = await foco(p)
        }
        const final = muestras['1000ms']
        const enElCampo = final.tag === 'TEXTAREA' && final.ariaLabel.startsWith(TRABAJO_PRACTICO.consigna(2, 2))
        medidas.push({ combinacion: nombre, vuelta, muestras, enElCampo })
      } finally {
        await p.close().catch(() => {})
      }
    }

    // Seguir no genera ni corrige: ni una vez a la IA.
    expect(pedidosDeIA, 'seguir no tiene que pedir nada a la IA').toEqual({ trabajoPractico: 0, generateQuiz: 0 })
    const mias = medidas.filter((m) => m.combinacion === nombre)
    const fallas = mias.filter((m) => !m.enElCampo).map((m) => `vuelta ${m.vuelta}: ${JSON.stringify(m.muestras['1000ms'])}`)
    expect(fallas, `a los 1000 ms el foco tiene que estar en el campo de la consigna 2 (${mias.length - fallas.length} de ${mias.length})`).toEqual([])
  })
}
