import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { contenido, marca, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { CURSOS_INSTITUTO } from '../lib/textos'
import { BASE } from './base'

/**
 * CU4 · La copia oculta del streaming, medida (docs/calidad/copia-oculta-cu4-2026-12-21.md). Sin IA. No se corre en CI.
 *
 * React 19 manda cada límite de Suspense resuelto en un `<div hidden id="S:n">` al final del `body`, fuera de `#contenido`.
 * Esta spec mide, por pantalla y por carga (un `MutationObserver` instalado antes de que cargue la página):
 *   - cuántos `div[hidden][id^="S:"]` hubo y cuánto vivió cada uno;
 *   - el máximo de copias simultáneas del marcador de la pantalla, en todo el documento y dentro de `#contenido`;
 *   - si alguna vez hubo DOS VISIBLES (`getClientRects().length > 0`): eso sería un doble render real (va a CU5);
 *   - los mensajes de consola de hidratación o de render del cliente.
 * Y afirma, al final de cada carga, que dentro de `#contenido` hay exactamente un marcador visible y que no se pidió IA.
 *
 * La dirección se pide siempre (CJ1): sin `E2E_BASE` no corre. Las salidas: anotaciones y `test-results/cu4-copia-oculta-<puerto>.json`.
 *
 *   dev:    CU4_VUELTAS=10 E2E_BASE=http://localhost:3100 npx playwright test e2e/cu4-copia-oculta.spec.ts --workers=1
 *   build:  CU4_VUELTAS=10 E2E_BASE=http://localhost:3200 E2E_SESION_BASE=http://localhost:3100 npx playwright test e2e/cu4-copia-oculta.spec.ts --workers=1
 *
 * `E2E_SESION_BASE`: un build no tiene el ingreso de desarrollo (`lib/dev-login.ts`, `NODE_ENV === 'development'`); la sesión se
 * saca de otro servidor de desarrollo (nunca :3000) y la cookie de `localhost` sirve en los dos puertos. Si no pasa,
 * `CU4_SOLO_PUBLICAS=1` mide solo `/i/instituto-demo` y `/informe/<inexistente>` (C161).
 * `CU4_VUELTAS` (1 por defecto): cargas por pantalla. Datos «stg-cu4-…» en staging, todo se borra en el `afterAll`.
 */
const VUELTAS = Math.max(1, Number(process.env.CU4_VUELTAS) || 1)
const SESION_BASE = (process.env.E2E_SESION_BASE ?? BASE).replace(/\/+$/, '')
const SOLO_PUBLICAS = process.env.CU4_SOLO_PUBLICAS === '1'
const PUERTO = new URL(BASE).port || '80'
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-cu4-docente-${SUFIJO}`
const ALUMNO_ID = `stg-cu4-alumno-${SUFIJO}`
const CURSO = `E2E CU4 · Curso ${marca()}`
const MATERIA = `E2E CU4 · Biología ${marca()}`
const INSTITUTO_SLUG = 'instituto-demo'
const C = CURSOS_INSTITUTO
const UNIDADES = [
  { name: 'Unidad 1: La célula', topics: [{ name: 'Estructura de la célula' }, { name: 'Membrana y transporte' }] },
  { name: 'Unidad 2: Genética', topics: [{ name: 'ADN y genes' }, { name: 'Herencia mendeliana' }] },
]
const SALIDA = `test-results/cu4-copia-oculta-${PUERTO}.json`
const MENSAJES = /hydrat|client render|Switched to client rendering/i

test.describe.configure({ mode: 'serial' })

const sqlPromesa = sqlDeStaging()
let ctxDocente: BrowserContext
let ctxAlumno: BrowserContext
let ctxPublico: BrowserContext
let institucionId = 0
let programaId = 0
let programaCreado = false
let miembroCreado = false
let cursoId = 0
let materiaId = 0
let llamadasDeIA = 0
let iaAntes = 0

interface Estado {
  ocultos: Record<string, { t0: number; t1: number | null }>
  maxDocumento: number
  maxContenido: number
  dosVisibles: boolean
}
interface Carga {
  ocultos: number
  vidaMs: number[]
  vivosAlFinal: number
  maxDocumento: number
  maxContenido: number
  dosVisibles: boolean
  visiblesEnContenido: number
  mensajes: string[]
}
interface Resumen {
  pantalla: string
  ruta: string
  marcador: string
  cargas: number
  cargasConS: number
  vidaMedianaMs: number | null
  vidaMaximaMs: number | null
  cargasConDosCopias: number
  cargasConDosCopiasEnContenido: number
  cargasConDosVisibles: number
  cargasConMensajes: number
  mensajes: string[]
}
const resumenes: Resumen[] = []

/** Instalado antes de que cargue la página: mira el documento entero cada vez que cambia. */
function instalarObservador(marcador: string) {
  const estado: Estado = { ocultos: {}, maxDocumento: 0, maxContenido: 0, dosVisibles: false }
  ;(window as unknown as { __cu4: Estado }).__cu4 = estado
  const visible = (el: Element) => (el as HTMLElement).getClientRects().length > 0
  const medir = () => {
    const ahora = performance.now()
    for (const d of document.querySelectorAll('div[hidden][id^="S:"]')) estado.ocultos[d.id] ??= { t0: ahora, t1: null }
    for (const [id, o] of Object.entries(estado.ocultos)) if (o.t1 === null && !document.getElementById(id)) o.t1 = ahora
    const enDocumento = [...document.querySelectorAll(marcador)]
    const enContenido = [...document.querySelectorAll(`#contenido ${marcador}`)]
    estado.maxDocumento = Math.max(estado.maxDocumento, enDocumento.length)
    estado.maxContenido = Math.max(estado.maxContenido, enContenido.length)
    if (enDocumento.filter(visible).length > 1) estado.dosVisibles = true
  }
  new MutationObserver(medir).observe(document, { childList: true, subtree: true, attributes: true })
  medir()
}

function mediana(v: number[]): number | null {
  if (!v.length) return null
  const o = [...v].sort((a, b) => a - b)
  const m = Math.floor(o.length / 2)
  return Math.round(o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2)
}

function resumir(pantalla: string, ruta: string, marcador: string, cargas: Carga[]): Resumen {
  const vidas = cargas.flatMap((c) => c.vidaMs)
  return {
    pantalla,
    ruta,
    marcador,
    cargas: cargas.length,
    cargasConS: cargas.filter((c) => c.ocultos > 0).length,
    vidaMedianaMs: mediana(vidas),
    vidaMaximaMs: vidas.length ? Math.round(Math.max(...vidas)) : null,
    cargasConDosCopias: cargas.filter((c) => c.maxDocumento >= 2).length,
    cargasConDosCopiasEnContenido: cargas.filter((c) => c.maxContenido >= 2).length,
    cargasConDosVisibles: cargas.filter((c) => c.dosVisibles).length,
    cargasConMensajes: cargas.filter((c) => c.mensajes.length > 0).length,
    mensajes: [...new Set(cargas.flatMap((c) => c.mensajes))].slice(0, 5),
  }
}

async function entrar(ctx: BrowserContext, userId: string) {
  // La sesión se pide a `SESION_BASE`; la cookie de localhost vale en cualquier puerto.
  const p = await ctx.newPage()
  const { csrfToken } = (await (await p.request.get(`${SESION_BASE}/api/auth/csrf`)).json()) as { csrfToken: string }
  const res = await p.request.post(`${SESION_BASE}/api/auth/callback/dev`, { form: { csrfToken, userId, callbackUrl: '/' } })
  expect(res.ok(), `el ingreso de desarrollo sólo existe en un servidor de desarrollo (${SESION_BASE})`).toBe(true)
  await p.close()
}

/** Ninguna llamada a la IA: se ataja y se cuenta (tiene que dar 0). */
async function atajarIA(ctx: BrowserContext) {
  await ctx.route(/\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/, (r) => {
    llamadasDeIA++
    return r.abort()
  })
}

/** Filas de ai_usage_log de los usuarios sembrados por esta corrida: otra sesión que use IA no da falso rojo. */
async function usosDeIA(): Promise<number> {
  const sql = await sqlPromesa
  const [f] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log WHERE user_id = ANY(${[DOCENTE_ID, ALUMNO_ID]})`) as { n: number }[]
  return Number(f.n)
}

async function crearCurso(p: Page): Promise<number> {
  await p.goto('/teacher/institucion/cursos')
  await expect(p.getByRole('heading', { name: C.docente.titulo, level: 1 })).toBeVisible({ timeout: 60_000 })
  await contenido(p).getByLabel(C.docente.crear.nombre, { exact: true }).fill(CURSO)
  await p.getByLabel(C.docente.crear.programa, { exact: true }).selectOption(String(programaId))
  await p.getByRole('button', { name: C.docente.crear.boton }).click()
  await expect(p.getByRole('textbox', { name: C.docente.link.etiqueta })).toBeVisible({ timeout: 60_000 })
  const sql = await sqlPromesa
  const [c] = (await sql`SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} AND nombre = ${CURSO}`) as { id: number }[]
  return Number(c.id)
}

test.beforeAll(async ({ browser }) => {
  mkdirSync('test-results', { recursive: true })
  const sql = await sqlPromesa
  iaAntes = await usosDeIA()
  const opciones = { baseURL: BASE, viewport: { width: 1280, height: 800 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' }
  ctxPublico = await browser.newContext(opciones)
  await atajarIA(ctxPublico)
  if (SOLO_PUBLICAS) return

  const [inst] = (await sql`SELECT id FROM instituciones WHERE slug = ${INSTITUTO_SLUG}`) as { id: number }[]
  if (!inst) throw new Error('No está el «Instituto Demo» en staging (scripts/seed-staging-instituto-demo.ts)')
  institucionId = Number(inst.id)
  const temario = [{ name: 'Unidad 1', topics: [{ id: 'cu4-t1', name: 'Límites' }, { id: 'cu4-t2', name: 'Derivadas' }] }]
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at) VALUES
      (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, ${`Docente Prueba CU4 ${SUFIJO}`}, 'DOCENTE', true, 'curso', NOW(), NOW()),
      (${ALUMNO_ID}, ${`${ALUMNO_ID}@staging.invalid`}, ${`Alumno Prueba CU4 ${SUFIJO}`}, 'ALUMNO', true, NULL, NOW(), NOW())
  `
  const [nuevo] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, nivel, temario, estado, creado_por, institucion_id)
    VALUES (${`stgcu4${SUFIJO}`.slice(0, 20)}, ${`Programa Prueba CU4 ${SUFIJO}`}, 'Carrera ficticia', 'Superior', ${JSON.stringify(temario)}::jsonb, 'publicado', ${DOCENTE_ID}, ${institucionId})
    RETURNING id
  `) as { id: number }[]
  programaId = Number(nuevo.id)
  programaCreado = true
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${institucionId}, ${DOCENTE_ID}, 'docente')`
  miembroCreado = true

  ctxDocente = await browser.newContext(opciones)
  ctxAlumno = await browser.newContext(opciones)
  for (const c of [ctxDocente, ctxAlumno]) {
    await sinPrimeraVez(c)
    await atajarIA(c)
  }
  await entrar(ctxDocente, DOCENTE_ID)
  await entrar(ctxAlumno, ALUMNO_ID)

  const docente = await ctxDocente.newPage()
  cursoId = await crearCurso(docente)
  await docente.close()
  const alumno = await ctxAlumno.newPage()
  const creada = await alumno.request.post('/api/autodidacta/materias', { data: { nombre: MATERIA, fechaExamen: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10), unidades: UNIDADES, area: 'ciencias_naturales' } })
  expect(creada.ok(), await creada.text()).toBe(true)
  materiaId = ((await creada.json()) as { id: number }).id
  await alumno.close()
})

test.afterAll(async () => {
  const sql = await sqlPromesa
  const iaDespues = await usosDeIA().catch(() => -1)
  writeFileSync(
    SALIDA,
    JSON.stringify({ base: BASE, sesionDe: SESION_BASE, vueltas: VUELTAS, soloPublicas: SOLO_PUBLICAS, llamadasDeIA, aiUsageLog: { antes: iaAntes, despues: iaDespues }, pantallas: resumenes }, null, 2),
  )
  for (const c of [ctxDocente, ctxAlumno, ctxPublico]) await c?.close().catch(() => {})
  const log = (que: string) => (e: unknown) => console.log(`[cu4-copia-oculta] limpieza de ${que}:`, String(e).slice(0, 160))
  await sql`DELETE FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID}`.catch(log('cursos'))
  for (const t of ['autodidacta_resultados', 'autodidacta_usos', 'ai_usage_log']) {
    await sql.query(`DELETE FROM ${t} WHERE user_id = $1`, [ALUMNO_ID]).catch(log(t))
  }
  await sql`DELETE FROM teacher_programs WHERE user_id = ${ALUMNO_ID}`.catch(log('materias'))
  if (miembroCreado) await sql`DELETE FROM miembros_institucion WHERE user_id = ${DOCENTE_ID}`.catch(log('membresía'))
  if (programaCreado) await sql`DELETE FROM programas_compartidos WHERE id = ${programaId}`.catch(log('programa'))
  await sql`DELETE FROM users WHERE id = ANY(${[DOCENTE_ID, ALUMNO_ID]})`.catch(log('usuarios'))
})

interface Pantalla {
  nombre: string
  quien: 'docente' | 'alumno' | 'publico'
  ruta: () => string
  marcador: () => string
}
const PANTALLAS: Pantalla[] = [
  { nombre: 'autodidacta', quien: 'alumno', ruta: () => `/autodidacta/${materiaId}`, marcador: () => `[data-materia-autodidacta="${materiaId}"]` },
  { nombre: 'cursos', quien: 'docente', ruta: () => '/teacher/institucion/cursos', marcador: () => 'h1' },
  { nombre: 'seguimiento', quien: 'docente', ruta: () => `/teacher/institucion/seguimiento?curso=${cursoId}`, marcador: () => '[data-seguimiento-del-curso]' },
  { nombre: 'banco', quien: 'docente', ruta: () => '/teacher/banco', marcador: () => 'h1' },
  { nombre: 'history', quien: 'alumno', ruta: () => '/history', marcador: () => 'h1' },
  { nombre: 'instituto', quien: 'publico', ruta: () => `/i/${INSTITUTO_SLUG}`, marcador: () => 'h1' },
  { nombre: 'informe-inexistente', quien: 'publico', ruta: () => `/informe/cu4-inexistente-${SUFIJO}`, marcador: () => 'h1' },
]

for (const pantalla of PANTALLAS) {
  test(`${pantalla.nombre} · ${VUELTAS} carga(s)`, async () => {
    test.skip(SOLO_PUBLICAS && pantalla.quien !== 'publico', 'CU4_SOLO_PUBLICAS=1 (C161)')
    test.setTimeout(120_000 + VUELTAS * 60_000)
    const ctx = { docente: ctxDocente, alumno: ctxAlumno, publico: ctxPublico }[pantalla.quien]
    const marcador = pantalla.marcador()
    const cargas: Carga[] = []
    for (let v = 0; v < VUELTAS; v++) {
      const page = await ctx.newPage()
      const mensajes: string[] = []
      page.on('console', (m) => MENSAJES.test(m.text()) && mensajes.push(`${m.type()}: ${m.text().slice(0, 160)}`))
      page.on('pageerror', (e) => MENSAJES.test(e.message) && mensajes.push(`pageerror: ${e.message.slice(0, 160)}`))
      await page.addInitScript(instalarObservador, marcador)
      await page.goto(pantalla.ruta(), { waitUntil: 'load' })
      const visiblesEnContenido = () =>
        page.evaluate((m) => [...document.querySelectorAll(`#contenido ${m}`)].filter((el) => (el as HTMLElement).getClientRects().length > 0).length, marcador)
      await expect.poll(visiblesEnContenido, { timeout: 60_000, message: `${pantalla.nombre}: ningún «${marcador}» visible en #contenido` }).toBeGreaterThan(0)
      // Que se revele lo que falte (la revelación agrupada tarda unos cientos de ms); si no termina, queda anotado en `vivosAlFinal`.
      await expect.poll(() => page.evaluate(() => document.querySelectorAll('div[hidden][id^="S:"]').length), { timeout: 10_000 }).toBe(0).catch(() => {})
      const medida = await page.evaluate(() => {
        const e = (window as unknown as { __cu4: Estado }).__cu4
        const ahora = performance.now()
        const o = Object.values(e.ocultos)
        return { ocultos: o.length, vidaMs: o.filter((x) => x.t1 !== null).map((x) => (x.t1 as number) - x.t0), vivosAlFinal: o.filter((x) => x.t1 === null).length, maxDocumento: e.maxDocumento, maxContenido: e.maxContenido, dosVisibles: e.dosVisibles, ahora }
      })
      const visibles = await visiblesEnContenido()
      cargas.push({ ...medida, visiblesEnContenido: visibles, mensajes })
      expect.soft(visibles, `${pantalla.nombre}, carga ${v + 1}: marcadores visibles dentro de #contenido`).toBe(1)
      await page.close()
    }
    const r = resumir(pantalla.nombre, pantalla.ruta(), marcador, cargas)
    resumenes.push(r)
    test.info().annotations.push({ type: `cu4:${pantalla.nombre}`, description: JSON.stringify(r) })
    expect(llamadasDeIA, 'llamadas atajadas a la IA').toBe(0)
  })
}

test('la IA: ninguna llamada atajada y ai_usage_log igual', async () => {
  expect(llamadasDeIA, 'llamadas atajadas a la IA').toBe(0)
  expect(await usosDeIA(), 'filas de ai_usage_log de los usuarios sembrados (solo lectura, staging)').toBe(iaAntes)
})
