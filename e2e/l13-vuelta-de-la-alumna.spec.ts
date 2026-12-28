import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { abrirAjustes, aparece, contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { carpetaDeCapturas } from './capturas'
import { llegarA } from './portal-ayudas'
import { fechaCompletaDeDiaAR } from '../lib/fecha-ar'
import { AUTODIDACTA, AUTODIDACTA_SIN_FECHA, PORTAL, PORTAL_VUELTA, REPASO, TRASPASO_COMPARTIDO } from '../lib/textos'

/**
 * L13.1-c · «La alumna vuelve». Sin IA (USD 0), sin ir a Google. docs/tandas/tanda-l13-1-2026-12-27.md.
 *
 *   1. La invitada `eqa-l13-<sufijo>` entra al portal de `instituto-demo` y abre una materia.
 *   2. Se le siembra por SQL una práctica con una respuesta errada de hace 2 días.
 *   3. En un `goto` nuevo a la portada: «Seguí con…», «para repasar» y «Guardá tu materia» con «Guardar con
 *      Google» (no se toca). «Ahora no» lo cierra y no vuelve en la misma pestaña. 390 y 1280 sin desborde ni axe grave.
 *   4. El HTML de la portada lleva `og:title` «Practicá con <instituto>».
 *   5. Sin cookies no hay «Seguí con…» ni el aviso.
 *   6. La cuenta `eqa-l13-alumna-<sufijo>`, con el mismo nombre, entra por el ingreso de desarrollo en el MISMO contexto (la cookie
 *      de invitada sigue): el traspaso se dispara solo desde la portada, sin Google. La materia queda en «Seguí con…».
 *   7. Con cuenta y sin fecha: «¿Cuándo rendís?»; con hoy+20 aparecen «Para hoy» y «Agendar en mi calendario»; `/autodidacta` dice «Hoy:».
 *   8. Las rutas de IA se pidieron 0 veces.
 *   9. Limpieza: todo lo `eqa-l13-` se borra y quedan 0 filas.
 *
 * El server necesita MAESTRIA_PORTAL_INSTITUCION=1 (además de lo de `npm run dev:staging`) y el seed del «Instituto Demo».
 *
 *   E2E_BASE=http://localhost:3000 npx playwright test e2e/l13-vuelta-de-la-alumna.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const SLUG = 'instituto-demo'
const MATERIA_DEL_PORTAL = 'Didáctica de la Matemática'
const PREFIJO = 'eqa-l13-'
const SUFIJO = Date.now().toString(36)
/** La invitada y la cuenta se llaman igual: así el traspaso no pregunta «¿Es tuya?». */
const NOMBRE = `${PREFIJO}${SUFIJO}`
const ALUMNA_ID = `${PREFIJO}alumna-${SUFIJO}`
const TEMA = `${PREFIJO}tema`
const PREGUNTA = { id: `${PREFIJO}q-${SUFIJO}`, texto: `¿Cuánto es 7 por 8? (${PREFIJO}${SUFIJO})`, opciones: ['54', '56', '58', '64'], correcta: 1, marcada: 0 }
const GRAVES = new Set(['serious', 'critical'])
const IA = /\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/
const CAPTURAS = carpetaDeCapturas('l13-vuelta')
const ANCHOS = [[390, 844], [1280, 800]] as const

const pedidosDeIA: string[] = []
const pedidosAGoogle: string[] = []
const contextos: BrowserContext[] = []

let sql: Awaited<ReturnType<typeof sqlDeStaging>> | undefined
let instituto = ''
let page: Page
let materiaId = 0
let invitadaId = ''
let nombreDeLaMateria = ''
let practicaSembrada = false
let materiaConCuenta = false

async function contextoNuevo(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(ctx)
  await sinPrimeraVez(ctx)
  const p = await ctx.newPage()
  p.on('request', (r) => {
    const url = new URL(r.url())
    if (IA.test(url.pathname)) pedidosDeIA.push(`${r.method()} ${url.pathname}`)
    if (url.hostname.endsWith('accounts.google.com') || url.pathname.startsWith('/api/auth/signin/google')) pedidosAGoogle.push(`${r.method()} ${url.pathname}`)
  })
  // Defensa: si algo llegara a una ruta de IA, no sale (y el caso 8 lo anota).
  await p.route(IA, (ruta) => ruta.abort('blockedbyclient'))
  return p
}

/** Borra TODO lo `eqa-l13-` (también lo que haya dejado una corrida cortada). La invitada se reconoce por el nombre. */
async function limpiar() {
  if (!sql) return
  const patron = `${PREFIJO}%`
  const log = (que: string) => (e: unknown) => console.log(`[l13] limpieza de ${que}:`, String(e).slice(0, 160))
  const personas = ((await sql`SELECT id FROM users WHERE id LIKE ${patron} OR name LIKE ${patron}`) as { id: string }[]).map((f) => f.id)
  if (personas.length === 0) return
  await sql`DELETE FROM quiz_answers WHERE quiz_attempt_id IN (SELECT id FROM quiz_attempts WHERE user_id = ANY(${personas}))`.catch(log('respuestas'))
  await sql`DELETE FROM quiz_attempts WHERE user_id = ANY(${personas})`.catch(log('intentos'))
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ANY(${personas})`.catch(log('resultados'))
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ANY(${personas})`.catch(log('usos'))
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${personas})`.catch(log('materias'))
  // Primero la invitada: apunta a la cuenta que la reclamó.
  await sql`DELETE FROM users WHERE id = ANY(${personas}) AND is_guest = TRUE`.catch(log('invitadas'))
  await sql`DELETE FROM users WHERE id = ANY(${personas})`.catch(log('cuentas'))
}

test.beforeAll(async ({ browser }) => {
  sql = await sqlDeStaging().catch(() => undefined)
  if (sql) {
    const [inst] = (await sql`SELECT nombre FROM instituciones WHERE slug = ${SLUG}`) as { nombre: string }[]
    if (!inst) throw new Error('No está el «Instituto Demo» en staging (scripts/seed-staging-instituto-demo.ts)')
    instituto = inst.nombre
  }
  page = await contextoNuevo(browser)
})

test.afterAll(async () => {
  try {
    await limpiar()
  } finally {
    for (const c of contextos) await c.close().catch(() => {})
  }
})

async function sinDesbordeNiGraves(p: Page, donde: string) {
  const { ancho, visible } = await p.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect(ancho, `${donde}: desborde horizontal (scrollWidth ${ancho} > clientWidth ${visible})`).toBeLessThanOrEqual(visible)
  const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  expect(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), `${donde}: axe`).toEqual([])
}

/** Revisa la pantalla actual a 390 y 1280 (sin recargar) y deja la captura; vuelve a 390. */
async function enLosDosAnchos(p: Page, nombre: string) {
  for (const [ancho, alto] of ANCHOS) {
    await p.setViewportSize({ width: ancho, height: alto })
    await sinDesbordeNiGraves(p, `${nombre} a ${ancho}`)
    await p.screenshot({ path: `${CAPTURAS}/${nombre}-${ancho}.png`, fullPage: true })
  }
  await p.setViewportSize({ width: 390, height: 844 })
}

const seguiCon = (p: Page) => contenido(p).getByRole('heading', { name: PORTAL.portada.seguiCon })
const avisoDeGuardar = (p: Page) => contenido(p).getByRole('region', { name: PORTAL_VUELTA.titulo })
const enlaceDeLaMateria = (p: Page) => contenido(p).locator(`a[href="/autodidacta/${materiaId}"]`)

test('1 · la invitada entra al portal y abre una materia', async () => {
  test.skip(!sql, 'sin base de staging')
  test.setTimeout(180_000)
  const respuesta = await page.goto(`/i/${SLUG}`)
  expect(respuesta?.status(), 'la portada devolvió 404: falta MAESTRIA_PORTAL_INSTITUCION=1 o el seed del instituto').toBe(200)
  await esperarHidratacion(page)
  await llegarA(page, MATERIA_DEL_PORTAL)
  await page.getByRole('button', { name: new RegExp(`^${MATERIA_DEL_PORTAL}`) }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Tu nombre', { exact: true }).fill(NOMBRE)
  await dialogo.getByRole('button', { name: `Entrar a ${MATERIA_DEL_PORTAL}` }).click()
  await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
  const id = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
  expect(id).toBeGreaterThan(0)
  const [m] = (await sql!`SELECT user_id, subject_name FROM teacher_programs WHERE id = ${id}`) as { user_id: string; subject_name: string }[]
  materiaId = id
  invitadaId = m.user_id
  nombreDeLaMateria = m.subject_name
  expect(invitadaId).toBeTruthy()
})

test('2 · se siembra una práctica con una respuesta errada de hace 2 días', async () => {
  test.skip(!invitadaId, 'depende del caso 1')
  const s = sql!
  const porTema = JSON.stringify([{ tema: TEMA, correctas: 0, total: 1 }])
  await s`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${invitadaId}, ${materiaId}, 'practica', ${porTema}::jsonb, NOW() - INTERVAL '2 days')`
  const [intento] = (await s`
    INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, materia_personal_id)
    VALUES (${invitadaId}, ${nombreDeLaMateria}, 'mixto', ARRAY[${TEMA}], 1, 0, 1, 0, false, NOW() - INTERVAL '2 days', ${materiaId})
    RETURNING id
  `) as { id: number }[]
  await s`
    INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, question_text, question_type, options, selected_answer, correct_answer, answer_payload, is_correct, explanation, topic_name, created_at)
    VALUES (${intento.id}, 0, ${PREGUNTA.id}, ${PREGUNTA.texto}, 'multiple_choice', ${JSON.stringify(PREGUNTA.opciones)}::jsonb, ${PREGUNTA.marcada}, ${PREGUNTA.correcta}, NULL, false, 'Explicación', ${TEMA}, NOW() - INTERVAL '2 days')
  `
  practicaSembrada = true
})

test('3 · al volver a la portada: «Seguí con…», «para repasar» y «Guardá tu materia»; «Ahora no» lo cierra', async () => {
  test.skip(!practicaSembrada, 'depende del caso 2')
  test.setTimeout(180_000)
  await page.goto(`/i/${SLUG}`)
  await esperarHidratacion(page)
  await expect(seguiCon(page)).toBeVisible({ timeout: 30_000 })
  await expect(enlaceDeLaMateria(page)).toContainText(nombreDeLaMateria)
  await expect(enlaceDeLaMateria(page)).toContainText(REPASO.aviso(1))
  const aviso = avisoDeGuardar(page)
  await expect(aviso).toBeVisible()
  await expect(aviso.getByRole('button', { name: PORTAL_VUELTA.boton })).toBeVisible()
  await enLosDosAnchos(page, 'portada-de-vuelta')

  await aviso.getByRole('button', { name: PORTAL_VUELTA.cerrar }).click()
  await expect(avisoDeGuardar(page)).toHaveCount(0)
  // La misma pestaña, otra visita a la portada: sigue cerrado.
  await page.goto(`/i/${SLUG}`)
  await esperarHidratacion(page)
  await expect(seguiCon(page)).toBeVisible({ timeout: 30_000 })
  await expect(avisoDeGuardar(page)).toHaveCount(0)
  expect(pedidosAGoogle, 'no se va a Google').toEqual([])
})

test('4 · el HTML de la portada lleva el nombre del instituto en og:title', async () => {
  test.skip(!sql, 'sin base de staging')
  const respuesta = await page.request.get(`/i/${SLUG}`)
  expect(respuesta.status()).toBe(200)
  const html = await respuesta.text()
  const meta = html.match(/<meta property="og:title" content="([^"]*)"/)?.[1]
  const sinEntidades = meta?.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  expect(sinEntidades, 'og:title en el HTML').toBe(PORTAL_VUELTA.metaTitulo(instituto))
})

test('5 · en otro navegador, sin cookies, no hay «Seguí con…»', async ({ browser }) => {
  test.skip(!practicaSembrada, 'depende del caso 2')
  const otra = await contextoNuevo(browser)
  await otra.goto(`/i/${SLUG}`)
  await esperarHidratacion(otra)
  await expect(contenido(otra).getByRole('heading', { level: 1, name: instituto })).toBeVisible()
  await expect(seguiCon(otra)).toHaveCount(0)
  await expect(avisoDeGuardar(otra)).toHaveCount(0)
})

test('6 · con una cuenta del mismo nombre, el traspaso deja la materia en «Seguí con…»', async () => {
  test.skip(!practicaSembrada, 'depende del caso 2')
  test.setTimeout(180_000)
  await sql!`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${ALUMNA_ID}, ${`${ALUMNA_ID}@example.com`}, ${NOMBRE}, 'ALUMNO', true, NOW(), NOW())
  `
  // Mismo contexto: la cookie de invitada sigue puesta. La portada dispara el traspaso sola.
  await entrarConId(page, ALUMNA_ID)
  const esElTraspaso = (r: { url(): string; request(): { method(): string } }) => new URL(r.url()).pathname === '/api/student/guest/claim' && r.request().method() === 'POST'
  const traspaso = page.waitForResponse(esElTraspaso, { timeout: 60_000 })
  await page.goto(`/i/${SLUG}`)
  let estado = (await traspaso).status()
  if (estado === 409) {
    const confirmado = page.waitForResponse(esElTraspaso, { timeout: 60_000 })
    await contenido(page).getByRole('button', { name: TRASPASO_COMPARTIDO.si, exact: true }).click()
    estado = (await confirmado).status()
  }
  expect(estado, 'el traspaso de la portada').toBe(200)
  expect(await aparece(seguiCon(page), 30_000), '«Seguí con…» con la cuenta').toBe(true)
  await expect(enlaceDeLaMateria(page)).toContainText(nombreDeLaMateria)
  // Con cuenta ya no se ofrece guardar.
  await expect(avisoDeGuardar(page)).toHaveCount(0)
  const [m] = (await sql!`SELECT user_id FROM teacher_programs WHERE id = ${materiaId}`) as { user_id: string }[]
  expect(m.user_id, 'la materia pasó a la cuenta').toBe(ALUMNA_ID)
  materiaConCuenta = true
})

test('7 · sin fecha se pregunta «¿Cuándo rendís?»; con la fecha aparecen «Para hoy», «Agendar» y «Hoy:»', async () => {
  test.skip(!materiaConCuenta, 'depende del caso 6')
  test.setTimeout(240_000)
  const enVeinteDias = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(Date.now() + 20 * 86_400_000))
  await page.goto(`/autodidacta/${materiaId}`)
  await esperarHidratacion(page)
  const tarjeta = contenido(page).locator('[data-poner-la-fecha]')
  await expect(tarjeta.getByRole('heading', { name: AUTODIDACTA_SIN_FECHA.titulo })).toBeVisible({ timeout: 60_000 })
  const paraHoy = contenido(page).getByRole('heading', { name: AUTODIDACTA.paraHoy, exact: true })
  const agendar = contenido(page).getByRole('link', { name: AUTODIDACTA.calendario.boton })
  await expect(paraHoy).toHaveCount(0)
  // L18-a: plegado, el link no sale por rol; se mira el bloque.
  await expect(contenido(page).locator('[data-agendar-examen]')).toHaveCount(0)
  await enLosDosAnchos(page, 'materia-sin-fecha')

  await tarjeta.locator('input[type="date"]').fill(enVeinteDias)
  await tarjeta.getByRole('button', { name: AUTODIDACTA_SIN_FECHA.boton }).click()
  await expect(tarjeta.getByText(AUTODIDACTA_SIN_FECHA.listo(fechaCompletaDeDiaAR(enVeinteDias))).first()).toBeVisible({ timeout: 30_000 })
  await expect(paraHoy).toBeVisible({ timeout: 30_000 })
  // L23-b (C428): la primera vez «Agendar» va dentro de la tarjeta, bajo «Listo», una sola vez y sin aviso en el encabezado.
  const bloque = contenido(page).locator('[data-agendar-examen]')
  await expect(bloque, 'un solo «Agendar»').toHaveCount(1)
  await expect(tarjeta.locator('[data-agendar-examen]')).toBeVisible()
  await expect(tarjeta.getByText(AUTODIDACTA.calendario.agendarPrimera, { exact: true })).toBeVisible()
  await expect(contenido(page).locator('[data-aviso-de-agendar] p')).toHaveCount(0)
  // El foco quedó en «Listo: …»: el Tab siguiente cae en «Agendar».
  await tarjeta.getByText(AUTODIDACTA_SIN_FECHA.listo(fechaCompletaDeDiaAR(enVeinteDias))).first().focus()
  await page.keyboard.press('Tab')
  await expect(tarjeta.getByRole('link', { name: AUTODIDACTA.calendario.boton })).toBeFocused()
  await enLosDosAnchos(page, 'materia-con-fecha')

  // Al recargar no hay tarjeta y «Agendar» vuelve a «Ajustes y calendario».
  await page.reload()
  await esperarHidratacion(page)
  await expect(paraHoy).toBeVisible({ timeout: 60_000 })
  await expect(tarjeta).toHaveCount(0)
  await abrirAjustes(page)
  await expect(agendar).toBeVisible()

  await page.goto('/autodidacta')
  await esperarHidratacion(page)
  const enLaLista = contenido(page).locator(`[data-materia="${materiaId}"]`)
  await expect(enLaLista.locator('[data-hoy-de-la-materia]')).toContainText(AUTODIDACTA.lista.hoy('').trim(), { timeout: 60_000 })
  await enLosDosAnchos(page, 'lista-con-hoy')
})

test('8 · ninguna ruta de IA se pidió', () => {
  expect(pedidosDeIA, 'rutas de IA pedidas').toEqual([])
})

test('9 · limpieza: 0 filas eqa-l13- después', async () => {
  test.skip(!sql, 'sin base de staging')
  await limpiar()
  const patron = `${PREFIJO}%`
  const [u] = (await sql!`SELECT COUNT(*)::int AS n FROM users WHERE id LIKE ${patron} OR name LIKE ${patron}`) as { n: number }[]
  expect(u.n).toBe(0)
  const personas = [invitadaId, ALUMNA_ID]
  const [a] = (await sql!`SELECT COUNT(*)::int AS n FROM quiz_attempts WHERE user_id = ANY(${personas})`) as { n: number }[]
  const [p] = (await sql!`SELECT COUNT(*)::int AS n FROM teacher_programs WHERE user_id = ANY(${personas})`) as { n: number }[]
  const [r] = (await sql!`SELECT COUNT(*)::int AS n FROM autodidacta_resultados WHERE user_id = ANY(${personas})`) as { n: number }[]
  expect([a.n, p.n, r.n]).toEqual([0, 0, 0])
})
