import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { contenido, entrarConId, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { CURSOS_INSTITUTO as C, PORTAL, TRASPASO_COMPARTIDO as P, TRASPASO_DE_INVITADO } from '../lib/textos'

/**
 * CZ1 · En una compu compartida, la práctica de una invitada no pasa a la cuenta de otra persona (C203). Sin IA (USD 0).
 * docs/tandas/tanda-cz-2026-12-21.md, «CZ1».
 *
 *   A. Otra persona, portada: con la cookie de «Ana Cz» entra «Bea Cz». Se ve la pregunta con el nombre; «No soy Ana Cz» → en la base la
 *      materia de Ana sigue con el `user_id` de la invitada y Bea no tiene ninguna del portal. La cookie sigue puesta.
 *   B. Otra persona, link del curso: Bea abre el link y aprieta «Sumarme» → la pregunta (queda antes del botón); «No soy…», «Sumarme» →
 *      Bea queda en el curso con una materia NUEVA y VACÍA; la de Ana sigue en la invitada.
 *   C. Otra persona, /aulas: Bea entra → la pregunta. Sin tocar nada, la base no cambia.
 *   D. La misma persona: la cookie de otra «Ana Cz» y la cuenta «Ana Cz Ficticia» → no hay pregunta y la portada hace el traspaso de CX1.
 *   E. «Sí, es mía»: la invitada «Anita Cz» y la cuenta «Ana Cz Segunda» → la pregunta, «Sí, es mía» y el traspaso se hace.
 *   F. 390 y 1280: sin desborde y axe sin serious ni critical. Las rutas de IA se pidieron 0 veces. Limpieza: 0 filas `stg-cz1-`.
 *
 * Siembra «stg-cz1-<sufijo>» (las personas, el curso) sobre el «Instituto Demo» de staging; las invitadas las crea la pantalla y se
 * limpian por id. Necesita el dev server con las cuatro llaves (ver la tanda).
 *
 *   E2E_BASE=http://localhost:3100 node scripts/qa/regresion-sin-ia.mjs --solo=cz1-compu-compartida
 *   (o E2E_BASE=http://localhost:3100 npx playwright test e2e/cz1-compu-compartida.spec.ts --workers=1)
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.describe.configure({ mode: 'serial' })

const SLUG = 'instituto-demo'
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `stg-cz1-docente-${SUFIJO}`
const BEA_ID = `stg-cz1-bea-${SUFIJO}`
const ANA_ID = `stg-cz1-ana-${SUFIJO}`
const ANA2_ID = `stg-cz1-ana2-${SUFIJO}`
const DOCENTE_NOMBRE = `stg-cz1 Docente ${SUFIJO}`
const CURSO = `stg-cz1 Curso ${SUFIJO}`
const MATERIA_DEL_PORTAL = 'Didáctica de la Matemática'
const GRAVES = new Set(['serious', 'critical'])
const IA = /\/api\/(generate-quiz|autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program|quiz\/grade-short-answer)/
const COOKIE_DE_INVITADA = 'maestria_guest'

const pedidosDeIA: string[] = []
const sqlPromesa = sqlDeStaging().catch(() => undefined)
const contextos: BrowserContext[] = []
/** Las invitadas las crea la pantalla (con el nombre que se escribe): se limpian por id. */
const invitadas: string[] = []

let institucionId = 0
let programaId = 0
let miembroCreado = false
let cursoId = 0
let urlDelLink = ''
let ctxDeAna: BrowserContext | null = null
let anaInvitadaId = ''
let anaMateriaId = 0

async function contextoNuevo(browser: Browser, ancho = 390, alto = 844): Promise<BrowserContext> {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: ancho, height: alto }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  contextos.push(ctx)
  await sinPrimeraVez(ctx)
  return ctx
}

/** Una pestaña NUEVA (su `sessionStorage` arranca vacío): ataja la IA y cuenta lo que se pidió. */
async function pestana(ctx: BrowserContext): Promise<Page> {
  const page = await ctx.newPage()
  page.on('request', (r) => {
    const ruta = new URL(r.url()).pathname
    if (IA.test(ruta)) pedidosDeIA.push(`${r.method()} ${ruta}`)
  })
  await page.route(IA, (ruta) => ruta.abort('blockedbyclient'))
  return page
}

async function sinDesborde(p: Page, donde: string) {
  const { ancho, visible } = await p.evaluate(() => ({ ancho: document.documentElement.scrollWidth, visible: document.documentElement.clientWidth }))
  expect(ancho, `${donde}: scrollWidth ${ancho} > clientWidth ${visible}`).toBeLessThanOrEqual(visible)
}

async function sinGravesDeAxe(p: Page, donde: string) {
  const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('nextjs-portal').analyze()
  expect(violations.filter((v) => GRAVES.has(String(v.impact))).map((v) => `${v.impact} · ${v.id}`), `${donde}: axe`).toEqual([])
}

/** La invitada entra al portal por la pantalla y abre la materia del programa; devuelve la materia y quién es. */
async function entrarComoInvitada(page: Page, nombre: string) {
  const respuesta = await page.goto(`/i/${SLUG}`)
  expect(respuesta?.status(), 'la portada devolvió 404: falta MAESTRIA_PORTAL_INSTITUCION=1 o el seed del instituto').toBe(200)
  await esperarHidratacion(page)
  for (const boton of await page.getByRole('button', { name: /^Profesorado/ }).all()) {
    if ((await boton.getAttribute('aria-expanded')) !== 'true') await boton.click()
  }
  await page.getByRole('button', { name: new RegExp(`^${MATERIA_DEL_PORTAL}`) }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Tu nombre', { exact: true }).fill(nombre)
  await dialogo.getByRole('button', { name: `Entrar a ${MATERIA_DEL_PORTAL}` }).click()
  await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
  const id = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
  expect(id).toBeGreaterThan(0)
  const sql = (await sqlPromesa)!
  const [m] = (await sql`SELECT user_id, subject_name FROM teacher_programs WHERE id = ${id}`) as { user_id: string; subject_name: string }[]
  invitadas.push(m.user_id)
  return { id, userId: m.user_id, nombre: m.subject_name }
}

/** Siembra resultados de práctica (no se genera nada), como lo deja /api/quiz/save-result. */
async function sembrarPractica(userId: string, programa: number, cuantos: number, materia: string) {
  const sql = (await sqlPromesa)!
  const por = JSON.stringify([{ tema: 'Tema stg-cz1', correctas: 2, total: 3 }])
  for (let i = 0; i < cuantos; i++) {
    await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el) VALUES (${userId}, ${programa}, 'practica', ${por}::jsonb, NOW() - ${`${i + 1} hours`}::interval)`
    await sql`
      INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, materia_personal_id)
      VALUES (${userId}, ${materia}, 'mixto', ARRAY['Tema stg-cz1'], 3, 2, 1, 67, true, NOW() - ${`${i + 1} hours`}::interval, ${programa})
    `
  }
}

const preguntaDe = (page: Page, nombre: string) => contenido(page).getByRole('region', { name: P.pregunta(nombre) })

async function materiasDelPortal(userId: string) {
  const sql = (await sqlPromesa)!
  return (await sql`
    SELECT id, user_id, status FROM teacher_programs WHERE user_id = ${userId} AND personal = TRUE AND programa_compartido_id = ${programaId} ORDER BY id
  `) as { id: number; user_id: string; status: string }[]
}

async function hayCookieDeInvitada(ctx: BrowserContext) {
  return (await ctx.cookies()).some((c) => c.name === COOKIE_DE_INVITADA)
}

test.beforeAll(async () => {
  const sql = await sqlPromesa
  if (!sql) return
  const [inst] = (await sql`SELECT id FROM instituciones WHERE slug = ${SLUG}`) as { id: number }[]
  if (!inst) throw new Error('No está el «Instituto Demo» en staging (scripts/seed-staging-instituto-demo.ts)')
  institucionId = Number(inst.id)
  const [prog] = (await sql`
    SELECT id FROM programas_compartidos
    WHERE institucion_id = ${institucionId} AND nivel = 'Superior' AND estado = 'publicado' AND nombre = ${MATERIA_DEL_PORTAL} LIMIT 1
  `) as { id: number }[]
  if (!prog) throw new Error(`No hay un programa Superior publicado «${MATERIA_DEL_PORTAL}» en el instituto de staging`)
  programaId = Number(prog.id)

  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at) VALUES
      (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, ${DOCENTE_NOMBRE}, 'DOCENTE', true, 'curso', NOW(), NOW()),
      (${BEA_ID}, ${`${BEA_ID}@staging.invalid`}, 'Bea Cz', NULL, true, NULL, NOW(), NOW()),
      (${ANA_ID}, ${`${ANA_ID}@staging.invalid`}, 'Ana Cz Ficticia', NULL, true, NULL, NOW(), NOW()),
      (${ANA2_ID}, ${`${ANA2_ID}@staging.invalid`}, 'Ana Cz Segunda', NULL, true, NULL, NOW(), NOW())
  `
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${institucionId}, ${DOCENTE_ID}, 'docente')`
  miembroCreado = true
})

async function limpiar() {
  const sql = await sqlPromesa
  if (!sql) return
  const log = (que: string) => (e: unknown) => console.log(`[cz1] limpieza de ${que}:`, String(e).slice(0, 160))
  const personas = [BEA_ID, ANA_ID, ANA2_ID, ...invitadas]
  await sql`UPDATE teacher_programs SET curso_id = NULL WHERE curso_id IN (SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID})`.catch(log('materias del curso'))
  await sql`DELETE FROM quiz_answers WHERE quiz_attempt_id IN (SELECT id FROM quiz_attempts WHERE user_id = ANY(${personas}))`.catch(log('respuestas'))
  await sql`DELETE FROM quiz_attempts WHERE user_id = ANY(${personas})`.catch(log('intentos'))
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ANY(${personas})`.catch(log('resultados'))
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${personas})`.catch(log('materias'))
  await sql`DELETE FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID}`.catch(log('cursos'))
  await sql`DELETE FROM miembros_institucion WHERE user_id = ${DOCENTE_ID}`.catch(log('membresía'))
  await sql`DELETE FROM users WHERE id = ANY(${[DOCENTE_ID, ...personas]})`.catch(log('usuarios'))
}

test.afterAll(async () => {
  try {
    await limpiar()
  } finally {
    for (const c of contextos) await c.close().catch(() => {})
  }
})

test('1 · la docente arma un curso del programa y lee su link', async ({ browser }) => {
  test.setTimeout(120_000)
  const page = await pestana(await contextoNuevo(browser, 1366, 800))
  await entrarConId(page, DOCENTE_ID)
  await page.goto('/teacher/institucion/cursos')
  await expect(page.getByRole('heading', { name: C.docente.titulo, level: 1 })).toBeVisible({ timeout: 60_000 })
  await contenido(page).getByLabel(C.docente.crear.nombre, { exact: true }).fill(CURSO)
  await page.getByLabel(C.docente.crear.programa, { exact: true }).selectOption(String(programaId))
  await page.getByRole('button', { name: C.docente.crear.boton }).click()
  const campo = page.getByRole('textbox', { name: C.docente.link.etiqueta })
  await expect(campo).toBeVisible({ timeout: 60_000 })
  urlDelLink = new URL(await campo.inputValue()).pathname
  expect(urlDelLink).toMatch(new RegExp(`/i/${SLUG}/c/[^/]+$`))
  const sql = (await sqlPromesa)!
  const [c] = (await sql`SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} AND nombre = ${CURSO}`) as { id: number }[]
  expect(c, 'el curso quedó en la base').toBeTruthy()
  cursoId = Number(c.id)
})

test('2 · A · otra persona, portada: se pregunta, «No soy Ana Cz» no mueve nada y la cookie sigue', async ({ browser }) => {
  test.skip(!cursoId, 'depende del caso 1')
  test.setTimeout(180_000)
  ctxDeAna = await contextoNuevo(browser)
  const ana = await pestana(ctxDeAna)
  const inv = await entrarComoInvitada(ana, 'Ana Cz')
  anaInvitadaId = inv.userId
  anaMateriaId = inv.id
  await sembrarPractica(anaInvitadaId, anaMateriaId, 2, inv.nombre)
  await ana.close()
  expect(await hayCookieDeInvitada(ctxDeAna), 'la cookie de Ana está en el contexto').toBe(true)

  // En la misma compu entra Bea con su cuenta.
  const page = await pestana(ctxDeAna)
  await entrarConId(page, BEA_ID)
  await page.goto(`/i/${SLUG}`)
  await esperarHidratacion(page)
  const pregunta = preguntaDe(page, 'Ana Cz')
  await expect(pregunta).toBeVisible({ timeout: 60_000 })
  await expect(contenido(page).getByText(TRASPASO_DE_INVITADO.titulo, { exact: true }), 'no hubo traspaso').toHaveCount(0)
  await sinDesborde(page, 'la pregunta en la portada a 390')
  await sinGravesDeAxe(page, 'la pregunta en la portada a 390')
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(pregunta).toBeVisible()
  await sinDesborde(page, 'la pregunta en la portada a 1280')
  await sinGravesDeAxe(page, 'la pregunta en la portada a 1280')

  await contenido(page).getByRole('button', { name: P.no('Ana Cz') }).click()
  await expect(pregunta, 'la pregunta se va').toHaveCount(0)

  expect((await materiasDelPortal(anaInvitadaId)).map((m) => Number(m.id)), 'la materia de Ana sigue con el user_id de la invitada').toEqual([anaMateriaId])
  expect(await materiasDelPortal(BEA_ID), 'Bea no tiene ninguna materia del portal').toEqual([])
  const sql = (await sqlPromesa)!
  const [g] = (await sql`SELECT claimed_by_user_id FROM users WHERE id = ${anaInvitadaId}`) as { claimed_by_user_id: string | null }[]
  expect(g.claimed_by_user_id, 'la invitada sigue sin reclamar').toBeNull()
  expect(await hayCookieDeInvitada(ctxDeAna!), 'la cookie de Ana sigue puesta').toBe(true)
  await page.close()
})

test('3 · B · otra persona, link del curso: la pregunta queda antes de «Sumarme»; «No soy…» y Bea queda con una materia nueva y vacía', async () => {
  test.skip(!cursoId || !ctxDeAna, 'depende de los casos 1 y 2')
  test.setTimeout(180_000)
  const page = await pestana(ctxDeAna!)
  await page.goto(urlDelLink)
  await expect(page.getByRole('heading', { name: C.sumarse.sumarte(CURSO, DOCENTE_NOMBRE), level: 1 })).toBeVisible({ timeout: 60_000 })
  await esperarHidratacion(page)
  await page.getByRole('button', { name: C.sumarse.boton }).click()
  const pregunta = preguntaDe(page, 'Ana Cz')
  await expect(pregunta).toBeVisible({ timeout: 60_000 })
  // La pregunta está ARRIBA del botón «Sumarme».
  const cajaPregunta = (await pregunta.boundingBox())!
  const cajaBoton = (await page.getByRole('button', { name: C.sumarse.boton }).boundingBox())!
  expect(cajaPregunta.y, 'la pregunta está antes de «Sumarme»').toBeLessThan(cajaBoton.y)
  await sinDesborde(page, 'el link del curso con la pregunta a 390')
  await sinGravesDeAxe(page, 'el link del curso con la pregunta a 390')
  expect((await materiasDelPortal(BEA_ID)), 'todavía no se sumó').toEqual([])

  await page.getByRole('button', { name: P.no('Ana Cz') }).click()
  await expect(pregunta).toHaveCount(0)
  const respuesta = page.waitForResponse((r) => new URL(r.url()).pathname === `/api/i/${SLUG}/cursos` && r.request().method() === 'POST', { timeout: 60_000 })
  await page.getByRole('button', { name: C.sumarse.boton }).click()
  const res = await respuesta
  expect(res.status()).toBe(200)
  expect(((await res.json()) as { traspaso?: boolean }).traspaso, 'no hubo traspaso').toBe(false)

  const deBea = await materiasDelPortal(BEA_ID)
  expect(deBea.length, 'Bea tiene UNA materia del portal, nueva').toBe(1)
  expect(Number(deBea[0].id)).not.toBe(anaMateriaId)
  const sql = (await sqlPromesa)!
  const [r] = (await sql`SELECT COUNT(*)::int AS n FROM autodidacta_resultados WHERE program_id = ${Number(deBea[0].id)}`) as { n: number }[]
  expect(r.n, 'vacía: sin resultados').toBe(0)
  const [cc] = (await sql`SELECT curso_id FROM teacher_programs WHERE id = ${Number(deBea[0].id)}`) as { curso_id: number | null }[]
  expect(Number(cc.curso_id), 'en el curso').toBe(cursoId)
  const deAna = await materiasDelPortal(anaInvitadaId)
  expect(deAna.map((m) => Number(m.id)), 'la materia de Ana sigue en la invitada').toEqual([anaMateriaId])
  const [n] = (await sql`SELECT COUNT(*)::int AS n FROM autodidacta_resultados WHERE program_id = ${anaMateriaId} AND user_id = ${anaInvitadaId}`) as { n: number }[]
  expect(n.n, 'con sus 2 resultados').toBe(2)
  expect(await hayCookieDeInvitada(ctxDeAna!), 'la cookie sigue').toBe(true)
  await page.close()
})

test('4 · C · otra persona, /aulas: la pregunta, y sin tocar nada la base no cambia', async () => {
  test.skip(!ctxDeAna, 'depende del caso 2')
  test.setTimeout(120_000)
  const sql = (await sqlPromesa)!
  const foto = async () => JSON.stringify(await sql`
    SELECT (SELECT COUNT(*) FROM teacher_programs WHERE user_id = ${anaInvitadaId}) AS materias_de_ana,
           (SELECT COUNT(*) FROM autodidacta_resultados WHERE user_id = ${anaInvitadaId}) AS resultados_de_ana,
           (SELECT COUNT(*) FROM quiz_attempts WHERE user_id = ${anaInvitadaId}) AS intentos_de_ana,
           (SELECT COUNT(*) FROM teacher_programs WHERE user_id = ${BEA_ID}) AS materias_de_bea,
           (SELECT claimed_by_user_id FROM users WHERE id = ${anaInvitadaId}) AS reclamada
  `)
  const antes = await foto()
  const page = await pestana(ctxDeAna!)
  await page.goto('/aulas')
  await expect(preguntaDe(page, 'Ana Cz')).toBeVisible({ timeout: 60_000 })
  await sinDesborde(page, '/aulas con la pregunta a 390')
  await sinGravesDeAxe(page, '/aulas con la pregunta a 390')
  expect(await foto(), 'la base no cambió').toBe(antes)
  expect(await hayCookieDeInvitada(ctxDeAna!), 'la cookie sigue').toBe(true)
  await page.close()
})

test('5 · D · la misma persona: sin pregunta, y la portada hace el traspaso de CX1', async ({ browser }) => {
  test.skip(!cursoId, 'depende del caso 1')
  test.setTimeout(180_000)
  const ctx = await contextoNuevo(browser)
  const inv = await pestana(ctx)
  const ana = await entrarComoInvitada(inv, 'Ana Cz')
  await sembrarPractica(ana.userId, ana.id, 2, ana.nombre)
  await inv.close()

  const page = await pestana(ctx)
  await entrarConId(page, ANA_ID)
  const traspaso = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/student/guest/claim' && r.request().method() === 'POST', { timeout: 60_000 })
  await page.goto(`/i/${SLUG}`)
  expect((await traspaso).status(), 'el traspaso de la portada').toBe(200)
  await expect(contenido(page).getByRole('heading', { name: PORTAL.portada.seguiCon })).toBeVisible({ timeout: 30_000 })
  await expect(contenido(page).getByRole('status').getByText(TRASPASO_DE_INVITADO.titulo, { exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: /En este navegador hay práctica de/ })).toHaveCount(0)

  expect((await materiasDelPortal(ANA_ID)).map((m) => Number(m.id)), 'la materia quedó en su cuenta').toEqual([ana.id])
  const sql = (await sqlPromesa)!
  const [r] = (await sql`SELECT COUNT(*)::int AS n FROM autodidacta_resultados WHERE program_id = ${ana.id} AND user_id = ${ANA_ID}`) as { n: number }[]
  expect(r.n, 'con sus 2 resultados').toBe(2)
  await sinDesborde(page, 'la portada con el traspaso a 390')
  await page.close()
})

test('6 · E · «Sí, es mía»: la invitada «Anita Cz» y la cuenta «Ana Cz Segunda»: se pregunta y el traspaso se hace', async ({ browser }) => {
  test.skip(!cursoId, 'depende del caso 1')
  test.setTimeout(180_000)
  const ctx = await contextoNuevo(browser)
  const inv = await pestana(ctx)
  const anita = await entrarComoInvitada(inv, 'Anita Cz')
  await sembrarPractica(anita.userId, anita.id, 2, anita.nombre)
  await inv.close()

  const page = await pestana(ctx)
  await entrarConId(page, ANA2_ID)
  await page.goto(`/i/${SLUG}`)
  await esperarHidratacion(page)
  const pregunta = preguntaDe(page, 'Anita Cz')
  await expect(pregunta).toBeVisible({ timeout: 60_000 })
  expect((await materiasDelPortal(ANA2_ID)), 'antes de contestar no hay nada en la cuenta').toEqual([])
  const traspaso = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/student/guest/claim' && r.request().method() === 'POST', { timeout: 60_000 })
  await contenido(page).getByRole('button', { name: P.si }).click()
  expect((await traspaso).status(), 'con la confirmación el traspaso sale').toBe(200)
  await expect(pregunta).toHaveCount(0, { timeout: 30_000 })
  await expect(contenido(page).getByRole('heading', { name: PORTAL.portada.seguiCon })).toBeVisible({ timeout: 30_000 })
  expect((await materiasDelPortal(ANA2_ID)).map((m) => Number(m.id)), 'la materia pasó a la cuenta').toEqual([anita.id])
  expect(await hayCookieDeInvitada(ctx), 'y la cookie se borró').toBe(false)
  await page.close()
})

test('7 · ninguna ruta de IA se pidió', () => {
  expect(pedidosDeIA, 'rutas de IA pedidas').toEqual([])
})

test('8 · limpieza: 0 filas stg-cz1- después', async () => {
  test.skip(!miembroCreado, 'sin siembra')
  await limpiar()
  const sql = (await sqlPromesa)!
  const [u] = (await sql`SELECT COUNT(*)::int AS n FROM users WHERE id LIKE ${'stg-cz1-%'} OR name LIKE ${'stg-cz1%'}`) as { n: number }[]
  expect(u.n).toBe(0)
  const [i] = (await sql`SELECT COUNT(*)::int AS n FROM users WHERE id = ANY(${invitadas})`) as { n: number }[]
  expect(i.n, 'ninguna invitada de la corrida').toBe(0)
  const [c] = (await sql`SELECT COUNT(*)::int AS n FROM cursos_institucion WHERE nombre LIKE ${'stg-cz1%'}`) as { n: number }[]
  expect(c.n).toBe(0)
})
