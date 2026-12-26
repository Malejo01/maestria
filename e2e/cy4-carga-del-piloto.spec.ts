import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, test, type Browser, type BrowserContext, type Cookie } from '@playwright/test'
import { sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion } from './az-ayudas'
import { BASE } from './base'
import { CONSENTIMIENTO_CURSO_VERSION } from '../lib/cursos-institucion'
import { hashDelToken, nuevoTokenDeInvitacion, venceElDe } from '../lib/instituciones'
import { PORTAL } from '../lib/textos'
import { mediana, medirPagina, PANTALLA, REDES } from '../scripts/qa/lib/vitales.mjs'
import { llegarA } from './portal-ayudas'

/**
 * CY4 · La carga de los caminos del piloto a 390, medida en un build de producción (docs/tandas/tanda-cy-2026-12-21.md, «CY4»).
 * Sin IA (USD 0) y sin cambios en la app. NO corre sin `CY4_MEDIR=1` (como los `*_IA_REAL`), así la regresión lo saltea.
 *
 * Condiciones de CH7, CI5, CJ5 y CS5: Chromium a 390 × 844, CPU 4×, «4G lenta» (150 ms, 1,6 Mbps), sin caché, mediana de 3 cargas
 * en frío con 3 s de espera después de `load` (scripts/qa/lib/vitales.mjs). Las sesiones salen de un servidor de desarrollo
 * (`E2E_SESION_BASE`, nunca :3000): la cookie de `localhost` vale en los dos puertos y `AUTH_SECRET` es el de staging.
 *
 * Pantallas: 0 la portada sin sesión (L9-4, control) · 1 link del curso sin sesión · 2 el mismo link con cuenta · 3 la portada con cuenta y el traspaso de la invitada ·
 * 4 la materia de la invitada · 5 cursos de la docente · 6 seguimiento (30 alumnas que comparten) · 7 ficha del instituto en el admin.
 *
 *   CY4_MEDIR=1 E2E_BASE=http://localhost:3200 E2E_SESION_BASE=http://localhost:3100 npx playwright test e2e/cy4-carga-del-piloto.spec.ts --workers=1 --output=<scratchpad>/cy4
 *
 * L9-4: con un solo server (el build), `E2E_SESION_BASE` puede ser igual a `E2E_BASE`. Ahí no existe el ingreso de desarrollo, así que
 * las pantallas que piden una cuenta (2, 3, 3b, 5, 6 y 7) se saltean; quedan la 0 y la 4 (la invitada entra por el portal):
 *
 *   CY4_MEDIR=1 E2E_BASE=http://localhost:3100 E2E_SESION_BASE=http://localhost:3100 npx playwright test e2e/cy4-carga-del-piloto.spec.ts --workers=1 -g " (0|4) · "
 *
 * Siembra «stg-cy4-<sufijo>» sobre el «Instituto Demo» de staging; se borra al terminar. La salida es `CY4_SALIDA` (JSON).
 */
const MEDIR = process.env.CY4_MEDIR === '1'
test.skip(!MEDIR, 'Medición del piloto: se corre solo con CY4_MEDIR=1 contra un build (:3200), ver el encabezado')
test.describe.configure({ mode: 'serial' })

const SESION_BASE = (process.env.E2E_SESION_BASE ?? '').replace(/\/+$/, '')
test.skip(MEDIR && !SESION_BASE, 'Falta E2E_SESION_BASE (el servidor de desarrollo de donde salen las sesiones, nunca :3000)')
/** L9-4 · Las sesiones salen del mismo servidor que se mide (un build): no hay ingreso de desarrollo para las cuentas. */
const SIN_CUENTAS = SESION_BASE === BASE.replace(/\/+$/, '')
const MOTIVO_SIN_CUENTAS = 'Pide una cuenta: E2E_SESION_BASE es el mismo servidor que se mide (sin ingreso de desarrollo)'
const SALIDA = process.env.CY4_SALIDA ?? 'test-results/cy4-medidas.json'
const ADMIN_ID = process.env.CY4_ADMIN_ID ?? 'stg-admin-qa'
const SLUG = 'instituto-demo'
const MATERIA_DEL_PORTAL = 'Didáctica de la Matemática'
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-cy4-docente-${SUFIJO}`
const CUENTA_ID = `stg-cy4-cuenta-${SUFIJO}`
const CUENTA_NUEVA = (i: number) => `stg-cy4-t${i}-${SUFIJO}`
const ALUMNA = (i: number) => `stg-cy4-a${String(i).padStart(2, '0')}-${SUFIJO}`
const ALUMNAS = 30
const CURSO_A = `stg-cy4 Curso A ${SUFIJO}`
const IA = /\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/

// Un temario con nombres largos, como el de CS6: 3 unidades de 4 temas.
const TEMARIO = [0, 1, 2].map((u) => ({
  name: `Unidad ${u + 1} · Fundamentación interdisciplinaria ficticia`,
  topics: [0, 1, 2, 3].map((t) => ({ id: `u${u + 1}t${t + 1}`, name: `Tema ${u + 1}.${t + 1} · Epistemología de la práctica profesionalizante` })),
}))
const TEMAS = TEMARIO.flatMap((u) => u.topics.map((t) => t.name))

const sqlPromesa = sqlDeStaging()
let institucionId = 0
let cursoId = 0
let token = ''
let usosAntes = -1
const pedidosDeIA: string[] = []
const contextos: BrowserContext[] = []
const resultados: Record<string, unknown>[] = []

type Medida = { fcp: number; lcp: number; cls: number; tbt: number; inp: number | null; js: number; finalUrl: string }

const log = (que: string) => (e: unknown) => console.log(`[cy4] limpieza de ${que}:`, String(e).slice(0, 160))

async function limpiar() {
  const sql = await sqlPromesa
  const personas = ((await sql`SELECT id FROM users WHERE id LIKE ${'stg-cy4-%'} OR name LIKE ${'stg-cy4-inv%'}`.catch(() => [])) as { id: string }[]).map((f) => f.id)
  await sql`UPDATE teacher_programs SET curso_id = NULL WHERE curso_id IN (SELECT id FROM cursos_institucion WHERE nombre LIKE ${'stg-cy4%'})`.catch(log('materias del curso'))
  await sql`DELETE FROM quiz_answers WHERE quiz_attempt_id IN (SELECT id FROM quiz_attempts WHERE user_id = ANY(${personas}))`.catch(log('respuestas'))
  await sql`DELETE FROM quiz_attempts WHERE user_id = ANY(${personas})`.catch(log('intentos'))
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ANY(${personas})`.catch(log('resultados'))
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${personas})`.catch(log('materias'))
  await sql`DELETE FROM cursos_institucion WHERE nombre LIKE ${'stg-cy4%'}`.catch(log('cursos'))
  await sql`DELETE FROM miembros_institucion WHERE user_id = ANY(${personas})`.catch(log('membresía'))
  await sql`DELETE FROM programas_compartidos WHERE slug LIKE ${'stgcy4%'}`.catch(log('programa'))
  await sql`DELETE FROM users WHERE id = ANY(${personas})`.catch(log('usuarios'))
}

async function totalDeUsos(): Promise<number> {
  const sql = await sqlPromesa
  const [f] = (await sql`SELECT COUNT(*)::int AS n FROM ai_usage_log`) as { n: number }[]
  return Number(f.n)
}

test.beforeAll(async () => {
  if (!MEDIR) return
  mkdirSync(SALIDA.replace(/[/\\][^/\\]+$/, '') || '.', { recursive: true })
  const sql = await sqlPromesa
  await limpiar() // restos de una corrida cortada
  usosAntes = await totalDeUsos()
  const [inst] = (await sql`SELECT id FROM instituciones WHERE slug = ${SLUG}`) as { id: number }[]
  if (!inst) throw new Error('No está el «Instituto Demo» en staging (scripts/seed-staging-instituto-demo.ts)')
  institucionId = Number(inst.id)
  const [prog] = (await sql`
    SELECT id FROM programas_compartidos
    WHERE institucion_id = ${institucionId} AND nivel = 'Superior' AND estado = 'publicado' AND nombre = ${MATERIA_DEL_PORTAL} LIMIT 1
  `) as { id: number }[]
  if (!prog) throw new Error(`No hay un programa Superior publicado «${MATERIA_DEL_PORTAL}» en el instituto de staging`)
  // la materia del portal y la del curso son del mismo programa, como en CX1

  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, ${`stg-cy4 Docente ${SUFIJO}`}, 'DOCENTE', true, 'curso', NOW(), NOW())
  `
  // El programa propio (temario largo) es el de los cursos: el seguimiento muestra sus temas.
  const [propio] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, nivel, temario, estado, creado_por, institucion_id)
    VALUES (${`stgcy4${SUFIJO}`.slice(0, 20)}, ${`stg-cy4 Seminario ficticio ${SUFIJO}`}, ${'stg-cy4 Tecnicatura ficticia'}, 'Superior', ${JSON.stringify(TEMARIO)}::jsonb, 'publicado', ${DOCENTE_ID}, ${institucionId})
    RETURNING id
  `) as { id: number }[]
  const programaPropio = Number(propio.id)

  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    VALUES (${CUENTA_ID}, ${`${CUENTA_ID}@staging.invalid`}, 'stg-cy4 Cuenta de la alumna', NULL, true, NULL, NOW(), NOW())
  `
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${institucionId}, ${DOCENTE_ID}, 'docente')`

  // Tres cursos de la docente: el A (con el link que abre la alumna) tiene las 30 alumnas que comparten.
  token = nuevoTokenDeInvitacion()
  const vence = venceElDe(new Date(), 30).toISOString()
  const [a] = (await sql`
    INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre, token_hash, vence_el)
    VALUES (${institucionId}, ${DOCENTE_ID}, ${programaPropio}, ${CURSO_A}, ${hashDelToken(token)}, ${vence})
    RETURNING id
  `) as { id: number }[]
  cursoId = Number(a.id)
  for (const letra of ['B', 'C']) {
    await sql`INSERT INTO cursos_institucion (institucion_id, docente_id, programa_compartido_id, nombre) VALUES (${institucionId}, ${DOCENTE_ID}, ${programaPropio}, ${`stg-cy4 Curso ${letra} ${SUFIJO}`})`
  }

  // 30 alumnas con nombre largo, con su materia en el curso A, compartiendo y con 3 prácticas sobre los 12 temas.
  const ids = Array.from({ length: ALUMNAS }, (_, i) => ALUMNA(i))
  const nombres = ids.map((_, i) => `Alumna${String(i).padStart(2, '0')}-Interdisciplinaria Apellido${String(i).padStart(2, '0')}-Ficticio de la Cuenca`)
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
    SELECT u.id, u.id || '@staging.invalid', u.nombre, 'ALUMNO', true, NULL, NOW(), NOW()
    FROM unnest(${ids}::text[], ${nombres}::text[]) AS u(id, nombre)
  `
  const perfil = '{}'
  await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal,
                                  programa_compartido_id, curso_id, compartir_con_profe, compartido_en, consentimiento_version, created_at, updated_at)
    SELECT u, ${`stg-cy4 Seminario ficticio ${SUFIJO}`}, 'book-open', 'teal', ${perfil}, ${JSON.stringify(TEMARIO)}, 'Superior', 'upload', 'active', TRUE,
           ${programaPropio}, ${cursoId}, TRUE, NOW(), ${CONSENTIMIENTO_CURSO_VERSION}, NOW(), NOW()
    FROM unnest(${ids}::text[]) AS u
  `
  for (const dias of [1, 3, 6]) {
    const por = JSON.stringify(TEMAS.map((tema, k) => ({ tema, correctas: (k + dias) % 4, total: 3 })))
    await sql`
      INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el)
      SELECT p.user_id, p.id, 'practica', ${por}::jsonb, NOW() - make_interval(days => ${dias})
      FROM teacher_programs p WHERE p.user_id = ANY(${ids}::text[])
    `
  }
})

test.afterAll(async () => {
  try {
    if (MEDIR) {
      await limpiar()
      const sql = await sqlPromesa
      const [u] = (await sql`SELECT COUNT(*)::int AS n FROM users WHERE id LIKE ${'stg-cy4-%'} OR name LIKE ${'stg-cy4%'}`) as { n: number }[]
      const [c] = (await sql`SELECT COUNT(*)::int AS n FROM cursos_institucion WHERE nombre LIKE ${'stg-cy4%'}`) as { n: number }[]
      const [p] = (await sql`SELECT COUNT(*)::int AS n FROM programas_compartidos WHERE slug LIKE ${'stgcy4%'}`) as { n: number }[]
      const usosDespues = await totalDeUsos()
      console.log(`[cy4] filas stg-cy4- después: usuarios ${u.n}, cursos ${c.n}, programas ${p.n}; ai_usage_log antes ${usosAntes}, después ${usosDespues}; pedidos de IA ${pedidosDeIA.length}`)
      writeFileSync(SALIDA, JSON.stringify({ base: BASE, usosAntes, usosDespues, filasDespues: { usuarios: u.n, cursos: c.n, programas: p.n }, pedidosDeIA: pedidosDeIA.length, chequeos, resultados }, null, 2))
    }
  } finally {
    for (const c of contextos) await c.close().catch(() => {})
  }
})

/** La sesión sale del servidor de desarrollo (`SESION_BASE`): la cookie de `localhost` vale en cualquier puerto. */
async function entrarEn(ctx: BrowserContext, userId: string) {
  const p = await ctx.newPage()
  const { csrfToken } = (await (await p.request.get(`${SESION_BASE}/api/auth/csrf`)).json()) as { csrfToken: string }
  const res = await p.request.post(`${SESION_BASE}/api/auth/callback/dev`, { form: { csrfToken, userId, callbackUrl: '/' } })
  expect(res.ok(), `el ingreso de desarrollo sólo existe en un servidor de desarrollo (${SESION_BASE})`).toBe(true)
  await p.close()
}

async function contextoNuevo(browser: Browser): Promise<BrowserContext> {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(ctx)
  await sinPrimeraVez(ctx)
  await ctx.route(IA, (r) => {
    pedidosDeIA.push(new URL(r.request().url()).pathname)
    return r.abort('blockedbyclient')
  })
  return ctx
}

async function sesionDe(browser: Browser, userId: string): Promise<Cookie[]> {
  const ctx = await contextoNuevo(browser)
  await entrarEn(ctx, userId)
  const cookies = await ctx.cookies()
  await ctx.close()
  return cookies
}

/** La invitada entra por la pantalla al portal de `SESION_BASE` y abre la materia (como CX1); devuelve la materia y quién es. */
async function entrarComoInvitada(ctx: BrowserContext, nombre: string) {
  const page = await ctx.newPage()
  const respuesta = await page.goto(`${SESION_BASE}/i/${SLUG}`)
  expect(respuesta?.status(), 'la portada devolvió 404: faltan las llaves del portal en el servidor de sesiones').toBe(200)
  await esperarHidratacion(page)
  await llegarA(page, MATERIA_DEL_PORTAL)
  await page.getByRole('button', { name: new RegExp(`^${MATERIA_DEL_PORTAL}`) }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Tu nombre', { exact: true }).fill(nombre)
  await dialogo.getByRole('button', { name: `Entrar a ${MATERIA_DEL_PORTAL}` }).click()
  await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
  const id = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
  const sql = await sqlPromesa
  const [m] = (await sql`SELECT user_id, subject_name FROM teacher_programs WHERE id = ${id}`) as { user_id: string; subject_name: string }[]
  // Dos prácticas, como las deja /api/quiz/save-result (no se genera nada).
  const por = JSON.stringify([{ tema: 'Tema stg-cy4', correctas: 2, total: 3 }])
  for (let i = 0; i < 2; i++) {
    await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${m.user_id}, ${id}, 'practica', ${por}::jsonb, NOW() - ${`${i + 1} hours`}::interval)`
    await sql`
      INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, materia_personal_id)
      VALUES (${m.user_id}, ${m.subject_name}, 'mixto', ARRAY['Tema stg-cy4'], 3, 2, 1, 67, true, NOW() - ${`${i + 1} hours`}::interval, ${id})
    `
  }
  await page.close()
  return { id, userId: m.user_id }
}

/** DC1 · Las filas de una persona que mueve el traspaso, y a quién quedó reclamada (solo tiene sentido para la invitada). */
type Filas = { materias: number; intentos: number; resultados: number; reclamadaPor: string | null }
async function filasDe(userId: string): Promise<Filas> {
  const sql = await sqlPromesa
  const [f] = (await sql`
    SELECT (SELECT COUNT(*)::int FROM teacher_programs WHERE user_id = ${userId}) AS materias,
           (SELECT COUNT(*)::int FROM quiz_attempts WHERE user_id = ${userId}) AS intentos,
           (SELECT COUNT(*)::int FROM autodidacta_resultados WHERE user_id = ${userId}) AS resultados,
           (SELECT claimed_by_user_id FROM users WHERE id = ${userId}) AS "reclamadaPor"
  `) as Filas[]
  return f
}

/** DC1 · El último par sembrado (el de la carga que acaba de salir) y lo que tenía la invitada antes de abrir la portada. */
type Par = { invitada: string; cuenta: string; antes: Filas }
let ultimoPar: Par | null = null

/** Una invitada con 2 prácticas y una cuenta nueva en el mismo contexto: lo que hay antes de abrir la portada (CX1, caso B). */
async function invitadaYCuenta(browser: Browser, i: number, nombreDeLaCuenta = `stg-cy4 Cuenta ${i}`): Promise<Cookie[]> {
  const ctx = await contextoNuevo(browser)
  const inv = await entrarComoInvitada(ctx, `stg-cy4-inv-${i}-${SUFIJO}`)
  const sql = await sqlPromesa
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at) VALUES (${CUENTA_NUEVA(i)}, ${`${CUENTA_NUEVA(i)}@staging.invalid`}, ${nombreDeLaCuenta}, NULL, true, NULL, NOW(), NOW())`
  await entrarEn(ctx, CUENTA_NUEVA(i))
  const cookies = await ctx.cookies()
  await ctx.close()
  ultimoPar = { invitada: inv.userId, cuenta: CUENTA_NUEVA(i), antes: await filasDe(inv.userId) }
  return cookies
}

/**
 * DC1 · El chequeo de datos después de cada carga (tanda DC, «A/B»). `traspaso` (la 3): la invitada queda sin filas y reclamada por la
 * cuenta, que tiene lo que tenía la invitada; se espera hasta 30 s porque el reclamo puede seguir en el servidor después de cerrar la
 * página. `pregunta` (la 3b): no se mueve nada, ni la invitada se reclama; se mira a los 3 s de la carga.
 */
const chequeos: { pantalla: string; ok: boolean; detalle: string }[] = []
async function chequearDatos(pantalla: string, caso: 'traspaso' | 'pregunta') {
  const par = ultimoPar
  if (!par) return
  ultimoPar = null
  let inv = await filasDe(par.invitada)
  if (caso === 'traspaso') {
    for (let t = 0; t < 60 && inv.reclamadaPor !== par.cuenta; t++) {
      await new Promise((r) => setTimeout(r, 500))
      inv = await filasDe(par.invitada)
    }
  } else {
    await new Promise((r) => setTimeout(r, 3000))
    inv = await filasDe(par.invitada)
  }
  const cuenta = await filasDe(par.cuenta)
  const ok =
    caso === 'traspaso'
      ? inv.reclamadaPor === par.cuenta && inv.materias === 0 && inv.intentos === 0 && inv.resultados === 0 &&
        cuenta.materias === par.antes.materias && cuenta.intentos === par.antes.intentos && cuenta.resultados === par.antes.resultados
      : inv.reclamadaPor === null && inv.materias === par.antes.materias && inv.intentos === par.antes.intentos && inv.resultados === par.antes.resultados &&
        cuenta.materias === 0 && cuenta.intentos === 0 && cuenta.resultados === 0
  const detalle = `antes ${JSON.stringify(par.antes)} · invitada ${JSON.stringify(inv)} · cuenta ${JSON.stringify({ ...cuenta, reclamadaPor: undefined })}`
  chequeos.push({ pantalla, ok, detalle })
  if (!ok) console.log(`[cy4] chequeo de datos de ${pantalla} (${caso}) FALLÓ: ${detalle}`)
  expect.soft(ok, `${pantalla}: chequeo de datos (${caso}) · ${detalle}`).toBe(true)
}

/** El navegador de la medición con la pantalla de un escritorio (el proyector de la ficha del admin); lo demás, igual. */
function escritorio(navegador: Browser, ancho: number): Pick<Browser, 'newContext'> {
  return {
    newContext: (opciones) =>
      navegador.newContext({
        ...opciones,
        viewport: { width: ancho, height: 768 },
        deviceScaleFactor: 1,
        isMobile: false,
        hasTouch: false,
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
      }),
  } as Pick<Browser, 'newContext'>
}

/**
 * Una carga de reconocimiento, con las mismas condiciones: dice si la pantalla anduvo (estado, ruta final) y cuál fue el elemento
 * del LCP. Con `esperar` mide cuánto tarda en aparecer ese texto desde el inicio de la navegación.
 */
async function sonda(navegador: Pick<Browser, 'newContext'>, url: string, cookies: Cookie[], esperar?: string, selector?: string) {
  const ctx = await navegador.newContext({ ...PANTALLA })
  try {
    await ctx.addCookies(cookies)
    const pagina = await ctx.newPage()
    const cdp = await ctx.newCDPSession(pagina)
    await cdp.send('Network.enable')
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
    await cdp.send('Network.emulateNetworkConditions', { offline: false, ...REDES['4g-lenta'] })
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    await pagina.addInitScript(() => {
      const w = window as unknown as { __lcp: string }
      w.__lcp = ''
      new PerformanceObserver((l) => {
        for (const e of l.getEntries() as (PerformanceEntry & { element?: Element; url?: string; size?: number })[]) {
          const el = e.element
          w.__lcp = el ? `${el.tagName.toLowerCase()}${e.url ? ` (imagen)` : ''}: ${(el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 70)}` : `sin elemento (${e.url ?? ''})`
        }
      }).observe({ type: 'largest-contentful-paint', buffered: true })
    })
    // DC1 · Paso 0: `fetch` envuelto para el reclamo (`/api/student/guest/claim`) y los RSC (el del `router.refresh()`). Tiempos desde el
    // inicio de la navegación: cuándo sale, cuándo llegan los encabezados y cuándo termina el cuerpo (leído de una copia).
    await pagina.addInitScript(() => {
      type Pedido = { tipo: 'claim' | 'rsc'; ruta: string; prefetch: boolean; inicio: number; respuesta: number | null; fin: number | null; estado: number | null }
      const w = window as unknown as { __pedidos: Pedido[] }
      w.__pedidos = []
      const original = window.fetch.bind(window)
      window.fetch = (entrada: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url
        const encabezados = new Headers(init?.headers ?? (entrada instanceof Request ? entrada.headers : undefined))
        const claim = url.includes('/api/student/guest/claim')
        const rsc = encabezados.get('rsc') === '1' || /[?&]_rsc=/.test(url)
        if (!claim && !rsc) return original(entrada, init)
        const p: Pedido = {
          tipo: claim ? 'claim' : 'rsc',
          ruta: new URL(url, location.href).pathname,
          prefetch: encabezados.has('next-router-prefetch') || encabezados.has('next-router-segment-prefetch'),
          inicio: performance.now(),
          respuesta: null,
          fin: null,
          estado: null,
        }
        w.__pedidos.push(p)
        return original(entrada, init).then((res) => {
          p.respuesta = performance.now()
          p.estado = res.status
          res.clone().arrayBuffer().then(
            () => { p.fin = performance.now() },
            () => {},
          )
          return res
        })
      }
    })
    const respuesta = await pagina.goto(url, { waitUntil: 'load', timeout: 120_000 })
    let apareceMs: number | null = null
    if (esperar) {
      apareceMs = await pagina
        .waitForFunction(([texto, marca]) => {
          const dentro = document.querySelector('#contenido') ?? document.body
          // DB6: con `selector` se espera ese elemento con el texto (la pregunta «¿Es tuya?» es un párrafo, no un título).
          return [...dentro.querySelectorAll(marca || 'h1,h2,h3')].some((h) => (h.textContent ?? '').includes(texto)) ? performance.now() : false
        }, [esperar, selector ?? ''] as [string, string], { timeout: 30_000, polling: 50 })
        .then((h) => h.jsonValue() as Promise<number>)
        .catch(() => null)
    }
    await pagina.waitForTimeout(1500)
    const lcp = await pagina.evaluate(() => (window as unknown as { __lcp: string }).__lcp)
    const pedidos = await pagina.evaluate(
      () => (window as unknown as { __pedidos: { tipo: string; ruta: string; prefetch: boolean; inicio: number; respuesta: number | null; fin: number | null; estado: number | null }[] }).__pedidos,
    )
    // El reclamo es el primero; el RSC del refresco es el primero que no es prefetch y sale después de la respuesta del reclamo.
    const claim = pedidos.find((p) => p.tipo === 'claim')
    const rsc = claim?.respuesta != null ? pedidos.find((p) => p.tipo === 'rsc' && !p.prefetch && p.inicio >= (claim.respuesta as number)) : undefined
    const r = (n: number | null | undefined) => (n == null ? null : Math.round(n))
    const paso0 = {
      claimSale: r(claim?.inicio),
      claimMs: claim?.fin != null ? r(claim.fin - claim.inicio) : null,
      claimEstado: claim?.estado ?? null,
      rscSale: r(rsc?.inicio),
      rscMs: rsc?.fin != null ? r(rsc.fin - rsc.inicio) : null,
      rscTermina: r(rsc?.fin),
      rscEstado: rsc?.estado ?? null,
      otrosRsc: pedidos.filter((p) => p.tipo === 'rsc' && p !== rsc).map((p) => `${p.prefetch ? 'prefetch ' : ''}${p.ruta}`),
    }
    return { estado: respuesta?.status() ?? 0, finalUrl: pagina.url(), lcpElemento: lcp, apareceMs: apareceMs == null ? null : Math.round(apareceMs), paso0 }
  } finally {
    await ctx.close()
  }
}

const redondo = (n: number | null) => (n == null ? null : Math.round(n))

async function medirPantalla(
  navegador: Pick<Browser, 'newContext'>,
  nombre: string,
  url: string,
  cookies: Cookie[],
  { cargas = 3, rutaEsperada, esperar, selector, cookiesPorCarga, chequeo }: { cargas?: number; rutaEsperada: RegExp; esperar?: string; selector?: string; cookiesPorCarga?: () => Promise<Cookie[]>; chequeo?: () => Promise<void> },
) {
  const reconocimiento = await sonda(navegador, url, cookiesPorCarga ? await cookiesPorCarga() : cookies, esperar, selector)
  await chequeo?.()
  const anduvo = reconocimiento.estado === 200 && rutaEsperada.test(new URL(reconocimiento.finalUrl).pathname)
  if (!anduvo) {
    resultados.push({ pantalla: nombre, url, medida: false, motivo: `estado ${reconocimiento.estado}, terminó en ${new URL(reconocimiento.finalUrl).pathname}`, reconocimiento })
    return
  }
  const tomas: Medida[] = []
  for (let i = 0; i < cargas; i++) {
    tomas.push((await medirPagina(navegador, url, { cookies: (cookiesPorCarga ? await cookiesPorCarga() : cookies) as never[], red: '4g-lenta', cpu: 4 })) as Medida)
    await chequeo?.()
  }
  const m = (k: keyof Medida) => mediana(tomas.map((t) => t[k] as number | null))
  const fila = {
    pantalla: nombre,
    url,
    medida: true,
    cargas,
    mediana: { fcp: redondo(m('fcp')), lcp: redondo(m('lcp')), cls: Math.round((m('cls') ?? 0) * 1000) / 1000, tbt: redondo(m('tbt')), inp: redondo(m('inp')), js: redondo(m('js')) },
    tomas: tomas.map((t) => ({ lcp: redondo(t.lcp), cls: Math.round(t.cls * 1000) / 1000, tbt: redondo(t.tbt), js: t.js, final: new URL(t.finalUrl).pathname })),
    lcpElemento: reconocimiento.lcpElemento,
    apareceMs: reconocimiento.apareceMs,
    paso0: [reconocimiento.paso0],
  }
  resultados.push(fila)
  console.log(`[cy4] ${nombre}: ${JSON.stringify(fila.mediana)} · LCP en ${fila.lcpElemento}${fila.apareceMs != null ? ` · «${esperar}» a los ${fila.apareceMs} ms` : ''}`)
  for (const t of tomas) expect(new URL(t.finalUrl).pathname, `${nombre}: la carga terminó donde se esperaba`).toMatch(rutaEsperada)
}

test('0 · la portada sin sesión (control de L9-4)', async ({ browser }) => {
  test.setTimeout(600_000)
  await medirPantalla(browser, '0 · /i/instituto-demo sin sesión', `${BASE}/i/${SLUG}`, [], { rutaEsperada: /\/i\/instituto-demo$/ })
})

test('1 · el link del curso sin sesión (lo que abre la alumna desde WhatsApp)', async ({ browser }) => {
  test.setTimeout(600_000)
  await medirPantalla(browser, '1 · /i/instituto-demo/c/‹token› sin sesión', `${BASE}/i/${SLUG}/c/${token}`, [], { rutaEsperada: /\/i\/instituto-demo\/c\// })
})

test('2 · el mismo link con una cuenta, antes de sumarse', async ({ browser }) => {
  test.skip(SIN_CUENTAS, MOTIVO_SIN_CUENTAS)
  test.setTimeout(600_000)
  const cookies = await sesionDe(browser, CUENTA_ID)
  await medirPantalla(browser, '2 · el link del curso con cuenta', `${BASE}/i/${SLUG}/c/${token}`, cookies, { rutaEsperada: /\/i\/instituto-demo\/c\// })
})

test('3 · la portada con cuenta que trae la cookie de una invitada con una práctica (traspaso de CX1 y línea de CX6)', async ({ browser }) => {
  test.skip(SIN_CUENTAS, MOTIVO_SIN_CUENTAS)
  test.setTimeout(900_000)
  // Cada carga gasta la invitada (el traspaso la reclama): cada una trae su par nuevo.
  let n = 0
  const nuevoPar = () => invitadaYCuenta(browser, n++)
  await medirPantalla(browser, '3 · /i/instituto-demo con cuenta + invitada (traspaso)', `${BASE}/i/${SLUG}`, [], {
    rutaEsperada: /\/i\/instituto-demo$/,
    esperar: PORTAL.portada.seguiCon,
    cookiesPorCarga: nuevoPar,
    chequeo: () => chequearDatos('3', 'traspaso'),
  })
  // La mediana del tiempo hasta «Seguí con…»: dos reconocimientos más (el primero ya salió en la fila).
  const extra: number[] = []
  const paso0: unknown[] = []
  for (let i = 0; i < 2; i++) {
    const r = await sonda(browser, `${BASE}/i/${SLUG}`, await nuevoPar(), PORTAL.portada.seguiCon)
    await chequearDatos('3', 'traspaso')
    if (r.apareceMs != null) extra.push(r.apareceMs)
    paso0.push(r.paso0)
  }
  const fila = resultados.find((r) => String(r.pantalla).startsWith('3 ·')) as Record<string, unknown> | undefined
  if (fila) {
    fila.paso0 = [...(fila.paso0 as unknown[]), ...paso0]
    fila.chequeos = chequeos.filter((c) => c.pantalla === '3')
    console.log(`[cy4] 3 · Paso 0: ${JSON.stringify(fila.paso0)}`)
    const todos = [fila.apareceMs as number | null, ...extra].filter((v): v is number => v != null)
    fila.seguiConMs = todos
    fila.seguiConMediana = mediana(todos)
    console.log(`[cy4] 3: «Seguí con…» aparece a los ${JSON.stringify(todos)} ms (mediana ${fila.seguiConMediana})`)
  }
})

test('3b · la misma portada con el nombre de la cuenta distinto al de la invitada: cuánto tarda en aparecer «¿Es tuya?» (DB6)', async ({ browser }) => {
  test.skip(SIN_CUENTAS, MOTIVO_SIN_CUENTAS)
  test.setTimeout(900_000)
  // La cuenta se llama distinto (primera palabra y nombre entero), así que el traspaso pregunta en vez de reclamar solo (CZ1).
  let n = 100
  const nuevoPar = () => invitadaYCuenta(browser, n++, `Zulema Ficticia ${SUFIJO}`)
  const marca = '¿Es tuya?'
  await medirPantalla(browser, '3b · /i/instituto-demo con cuenta + invitada de otro nombre (pregunta)', `${BASE}/i/${SLUG}`, [], {
    rutaEsperada: /\/i\/instituto-demo$/,
    esperar: marca,
    selector: '[data-pregunta-del-traspaso]',
    cookiesPorCarga: nuevoPar,
    chequeo: () => chequearDatos('3b', 'pregunta'),
  })
  const extra: number[] = []
  const paso0: unknown[] = []
  for (let i = 0; i < 2; i++) {
    const r = await sonda(browser, `${BASE}/i/${SLUG}`, await nuevoPar(), marca, '[data-pregunta-del-traspaso]')
    await chequearDatos('3b', 'pregunta')
    if (r.apareceMs != null) extra.push(r.apareceMs)
    paso0.push(r.paso0)
  }
  const fila = resultados.find((r) => String(r.pantalla).startsWith('3b ·')) as Record<string, unknown> | undefined
  if (fila) {
    fila.paso0 = [...(fila.paso0 as unknown[]), ...paso0]
    fila.chequeos = chequeos.filter((c) => c.pantalla === '3b')
    console.log(`[cy4] 3b · Paso 0: ${JSON.stringify(fila.paso0)}`)
    const todos = [fila.apareceMs as number | null, ...extra].filter((v): v is number => v != null)
    fila.preguntaMs = todos
    fila.preguntaMediana = mediana(todos)
    console.log(`[cy4] 3b: «${marca}» aparece a los ${JSON.stringify(todos)} ms (mediana ${fila.preguntaMediana})`)
  }
})

test('4 · la materia de la invitada del portal, con 2 resultados', async ({ browser }) => {
  test.setTimeout(600_000)
  const ctx = await contextoNuevo(browser)
  const inv = await entrarComoInvitada(ctx, `stg-cy4-inv-m-${SUFIJO}`)
  const cookies = await ctx.cookies()
  await ctx.close()
  await medirPantalla(browser, '4 · /autodidacta/‹id› de la invitada (2 resultados)', `${BASE}/autodidacta/${inv.id}`, cookies, { rutaEsperada: /\/autodidacta\/\d+$/ })
})

test('5 · los cursos de una docente con 3 cursos', async ({ browser }) => {
  test.skip(SIN_CUENTAS, MOTIVO_SIN_CUENTAS)
  test.setTimeout(600_000)
  const cookies = await sesionDe(browser, DOCENTE_ID)
  await medirPantalla(browser, '5 · /teacher/institucion/cursos (3 cursos)', `${BASE}/teacher/institucion/cursos`, cookies, { rutaEsperada: /\/teacher\/institucion\/cursos$/ })
})

test('6 · el seguimiento del curso con 30 alumnas que comparten', async ({ browser }) => {
  test.skip(SIN_CUENTAS, MOTIVO_SIN_CUENTAS)
  test.setTimeout(600_000)
  const cookies = await sesionDe(browser, DOCENTE_ID)
  await medirPantalla(browser, `6 · /teacher/institucion/seguimiento?curso=‹id› (${ALUMNAS} alumnas)`, `${BASE}/teacher/institucion/seguimiento?curso=${cursoId}`, cookies, { rutaEsperada: /\/teacher\/institucion\/seguimiento$/ })
})

test('7 · la ficha del instituto en el admin, a 390 y a 1366', async ({ browser }) => {
  test.skip(SIN_CUENTAS, MOTIVO_SIN_CUENTAS)
  test.setTimeout(900_000)
  const cookies = await sesionDe(browser, ADMIN_ID)
  const url = `${BASE}/admin/instituciones/${institucionId}`
  await medirPantalla(browser, '7a · /admin/instituciones/‹id› a 390', url, cookies, { rutaEsperada: /\/admin\/instituciones\/\d+$/ })
  await medirPantalla(escritorio(browser, 1366), '7b · /admin/instituciones/‹id› a 1366', url, cookies, { rutaEsperada: /\/admin\/instituciones\/\d+$/ })
})

test('8 · ninguna ruta de IA se pidió', () => {
  expect(pedidosDeIA, 'rutas de IA pedidas').toEqual([])
})
