import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { cobroFirmado, contenido, entrarConId, responderUna, simularGeneracion, sqlDeStaging } from './ayudas'
import { sinPrimeraVez } from './ar1-ayudas'
import { esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { BASE } from './base'
import { llegarA, tarjeta } from './portal-ayudas'
import { CUESTIONARIO_EMPEZADO, CURSOS_INSTITUTO as C, PORTAL, TRASPASO_DE_INVITADO } from '../lib/textos'

/**
 * L54 · C662: cerrar un curso con link, de punta a punta, contra staging con la 092 corrida.
 * La docente crea el curso en la pantalla, una cuenta se suma, la docente lo cierra por la pantalla y esa cuenta ve
 * «Este curso se cerró» en el link y en su materia; otra que nunca entró ve la 404. El disparador deja
 * `curso_cerrado_id` anotado.
 *
 * Revisión L51-L53 (1) y (3): el traspaso real. Una invitada del portal tiene una práctica (sembrada) y deja el diagnóstico a medias
 * (generación simulada, cobro firmado como el real); entra con una cuenta que ya tenía esa materia, ve «Progreso recuperado» y termina
 * el diagnóstico, que se guarda con el cobro firmado para la invitada (`paresDelInvitado`) en la materia de la cuenta (`json_object_agg`).
 *
 * La cadena: dos invitadas del portal que la docente une (A pasa a B) y una cuenta que entra después; el diagnóstico de A, a medias,
 * se termina y queda un solo uso.
 *
 * Sin IA. Datos `eqa-l54-` sobre el «Instituto Demo», borrados al final. Exige las llaves institucionales y las del portal.
 *
 *   E2E_BASE=http://localhost:3100 npx playwright test e2e/l54.spec.ts --workers=1
 */
test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)

const PREFIJO = 'eqa-l54-'
const SUFIJO = Date.now().toString(36)
const DOCENTE_ID = `${PREFIJO}${SUFIJO}-doc`
const ALUMNO_ID = `${PREFIJO}${SUFIJO}-alu`
const AJENO_ID = `${PREFIJO}${SUFIJO}-aje`
const CURSO = `${PREFIJO}Curso ${SUFIJO}`
const INSTITUTO_SLUG = 'instituto-demo'
const CUENTA_ID = `${PREFIJO}${SUFIJO}-cue`
const INVITADA = `${PREFIJO}inv-${SUFIJO}`
const MATERIA_DEL_PORTAL = 'Didáctica de la Matemática'
const IA = /\/api\/(autodidacta\/[^/]+\/trabajo-practico|curriculum\/|quiz\/grade-short-answer|quiz\/explain)/

const sqlPromesa = sqlDeStaging()
type Sql = Awaited<typeof sqlPromesa>

/** Solo lo de esta corrida (`SUFIJO` va en los ids y en el nombre de la invitada): dos corridas a la vez no se borran entre sí. */
const DE_ESTA_CORRIDA = `${PREFIJO}%${SUFIJO}%`

async function limpiar(sql: Sql, ids: string) {
  // Primero las materias sueltan el curso (teacher_programs.curso_id es ON DELETE RESTRICT).
  await sql`UPDATE teacher_programs SET curso_id = NULL WHERE curso_id IN (SELECT id FROM cursos_institucion WHERE docente_id LIKE ${ids})`
  // Las invitadas tienen id `guest_…`: se las reconoce por el nombre.
  const personas = ((await sql`SELECT id FROM users WHERE id LIKE ${ids} OR (is_guest = TRUE AND name LIKE ${ids})`) as { id: string }[]).map((f) => f.id)
  await sql`DELETE FROM classroom_members WHERE user_id = ANY(${personas}::text[]) OR classroom_id IN (SELECT id FROM classrooms WHERE teacher_id LIKE ${ids})`
  await sql`DELETE FROM classrooms WHERE teacher_id LIKE ${ids}`
  await sql`DELETE FROM quiz_answers WHERE quiz_attempt_id IN (SELECT id FROM quiz_attempts WHERE user_id = ANY(${personas}::text[]))`
  await sql`DELETE FROM quiz_attempts WHERE user_id = ANY(${personas}::text[])`
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ANY(${personas}::text[])`
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ANY(${personas}::text[])`
  await sql`DELETE FROM teacher_programs WHERE user_id = ANY(${personas}::text[])`
  await sql`DELETE FROM cursos_institucion WHERE docente_id LIKE ${ids}`
  await sql`DELETE FROM miembros_institucion WHERE user_id LIKE ${ids}`
  await sql`DELETE FROM users WHERE id = ANY(${personas}::text[])`
}

async function abrir(browser: import('@playwright/test').Browser, id: string, width: number, height: number): Promise<[BrowserContext, Page]> {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width, height }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' })
  await sinPrimeraVez(ctx)
  const page = await ctx.newPage()
  page.setDefaultTimeout(60_000)
  await entrarConId(page, id)
  return [ctx, page]
}

// Antes no se borra nada: podría haber otra corrida en curso.
test.afterAll(async () => {
  const sql = await sqlPromesa
  const ids = DE_ESTA_CORRIDA
  await limpiar(sql, ids)
  const [q] = (await sql`SELECT (SELECT COUNT(*) FROM users WHERE id LIKE ${ids} OR name LIKE ${ids})::int + (SELECT COUNT(*) FROM cursos_institucion WHERE docente_id LIKE ${ids})::int AS n`) as { n: number }[]
  expect(q.n).toBe(0)
})

test('C662 · cerrar el curso: quien estaba lo ve cerrado en el link y en su materia; quien no, la 404', async ({ browser }) => {
  test.setTimeout(420_000)
  const sql = await sqlPromesa
  const [inst] = (await sql`SELECT id FROM instituciones WHERE slug = ${INSTITUTO_SLUG}`) as { id: number }[]
  if (!inst) throw new Error('No está el «Instituto Demo» en staging (scripts/seed-staging-instituto-demo.ts)')
  const [programa] = (await sql`
    SELECT id FROM programas_compartidos WHERE institucion_id = ${inst.id} AND nivel = 'Superior' AND estado = 'publicado' ORDER BY id LIMIT 1
  `) as { id: number }[]
  if (!programa) throw new Error('El «Instituto Demo» no tiene un programa publicado')

  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at) VALUES
      (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, ${'Docente Ficticia L54'}, 'DOCENTE', true, 'curso', NOW(), NOW()),
      (${ALUMNO_ID}, ${`${ALUMNO_ID}@staging.invalid`}, ${'Alumna Ficticia L54'}, 'ALUMNO', true, NULL, NOW(), NOW()),
      (${AJENO_ID}, ${`${AJENO_ID}@staging.invalid`}, ${'Alumno Ajeno L54'}, 'ALUMNO', true, NULL, NOW(), NOW())
  `
  await sql`INSERT INTO miembros_institucion (institucion_id, user_id, rol) VALUES (${inst.id}, ${DOCENTE_ID}, 'docente')`

  const [ctxDocente, docente] = await abrir(browser, DOCENTE_ID, 1366, 800)
  const [ctxAlumno, alumno] = await abrir(browser, ALUMNO_ID, 390, 844)
  const [ctxAjeno, ajeno] = await abrir(browser, AJENO_ID, 390, 844)

  // La docente crea el curso en la pantalla y lee el link.
  await docente.goto('/teacher/institucion/cursos', { timeout: 120_000 })
  await esperarHidratacion(docente)
  const cursos = contenido(docente)
  await contenido(docente).getByLabel(C.docente.crear.nombre, { exact: true }).fill(CURSO)
  await cursos.getByLabel(C.docente.crear.programa, { exact: true }).selectOption(String(programa.id))
  await cursos.getByRole('button', { name: C.docente.crear.boton }).click()
  const campo = cursos.getByRole('textbox', { name: C.docente.link.etiqueta })
  await expect(campo).toBeVisible({ timeout: 120_000 })
  const link = new URL(await campo.inputValue()).pathname

  // La alumna se suma.
  await alumno.goto(link, { timeout: 120_000 })
  await esperarHidratacion(alumno)
  await contenido(alumno).getByRole('button', { name: C.sumarse.boton }).click()
  await alumno.waitForURL(/\/autodidacta\/\d+/, { timeout: 120_000 })
  const materia = Number(new URL(alumno.url()).pathname.split('/').pop())

  const anotado = async () =>
    ((await sql`SELECT curso_id, curso_cerrado_id FROM teacher_programs WHERE id = ${materia} AND user_id = ${ALUMNO_ID}`) as { curso_id: number | null; curso_cerrado_id: number | null }[])[0]
  const [curso] = (await sql`SELECT id FROM cursos_institucion WHERE docente_id = ${DOCENTE_ID} AND nombre = ${CURSO}`) as { id: number }[]
  expect(await anotado()).toEqual({ curso_id: curso.id, curso_cerrado_id: null })

  // La docente lo cierra desde la pantalla, con su confirmación.
  await cursos.getByRole('listitem').filter({ hasText: CURSO }).getByRole('button', { name: C.docente.cerrar.boton }).click()
  await docente.getByRole('alertdialog').getByRole('button', { name: C.docente.cerrar.confirmar }).click()
  await expect(cursos.getByText(C.docente.cerrar.listo(CURSO))).toBeAttached({ timeout: 60_000 })
  expect(await anotado(), 'el disparador de la 092 anotó el curso cerrado').toEqual({ curso_id: null, curso_cerrado_id: curso.id })

  // En el link.
  await alumno.goto(link, { timeout: 120_000 })
  const enElLink = contenido(alumno).locator('[data-curso-cerrado]')
  await expect(enElLink.getByRole('heading', { name: C.cerrado.titulo, level: 1 })).toBeVisible()
  await expect(enElLink.getByRole('link', { name: C.sumarse.irAMiMateria })).toHaveAttribute('href', `/autodidacta/${materia}`)

  // En su materia.
  await alumno.goto(`/autodidacta/${materia}`, { timeout: 120_000 })
  await expect(contenido(alumno).locator('[data-curso-cerrado]')).toHaveText(`${C.cerrado.titulo}. ${C.cerrado.detalle}`)

  // Quien nunca entró: la 404 de siempre.
  await ajeno.goto(link, { timeout: 120_000 })
  await expect(contenido(ajeno).locator('[data-link-de-curso-no-sirve]')).toBeVisible()
  await expect(contenido(ajeno).getByText(C.cerrado.titulo)).toHaveCount(0)

  for (const ctx of [ctxDocente, ctxAlumno, ctxAjeno]) await ctx.close()
})

async function contextoDeAlumna(browser: import('@playwright/test').Browser) {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', reducedMotion: 'reduce' })
  await sinPrimeraVez(ctx)
  await ctx.route(IA, (ruta) => ruta.abort())
  const page = await ctx.newPage()
  page.setDefaultTimeout(60_000)
  return { ctx, page }
}

async function abrirLaMateria(page: Page) {
  await page.goto(`/i/${INSTITUTO_SLUG}`, { timeout: 120_000 })
  await esperarHidratacion(page)
  await llegarA(page, MATERIA_DEL_PORTAL)
  await tarjeta(page, MATERIA_DEL_PORTAL).click()
}

async function materiaDeLaUrl(page: Page) {
  await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 120_000 })
  return Number(new URL(page.url()).pathname.split('/').pop())
}

const claveDelBorrador = (usuario: string, materia: number) => `maestria:borrador:${usuario}:materia-${materia}`

async function entrarComoInvitada(sql: Sql, page: Page, nombre: string) {
  await abrirLaMateria(page)
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel(PORTAL.entrar.campo, { exact: true }).fill(nombre)
  await dialogo.getByRole('button', { name: PORTAL.entrar.boton(MATERIA_DEL_PORTAL), exact: true }).click()
  const materia = await materiaDeLaUrl(page)
  const [{ user_id: id }] = (await sql`SELECT user_id FROM teacher_programs WHERE id = ${materia}`) as { user_id: string }[]
  return { id, materia }
}

/** Lo practicado se siembra (generar de verdad costaría). */
async function sembrarPractica(sql: Sql, userId: string, materia: number) {
  const porTema = JSON.stringify([{ tema: 'Tema eqa-l54', correctas: 2, total: 3 }])
  await sql`INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, creado_el)
            VALUES (${userId}, ${materia}, 'practica', ${porTema}::jsonb, NOW() - INTERVAL '1 hour')`
}

/** Empieza el diagnóstico (generación simulada, cobro firmado), contesta una y deja el borrador. Devuelve cuántas preguntas son. */
async function dejarElDiagnosticoAMedias(page: Page, invitadaId: string, materia: number) {
  await simularGeneracion(page, { diagnostico: { userId: invitadaId, programId: materia } })
  await page.reload()
  await esperarHidratacion(page)
  const pedido = page.waitForRequest((r) => new URL(r.url()).pathname === '/api/generate-quiz')
  await contenido(page).getByRole('button', { name: /^Hacer el diagnóstico/ }).click()
  const cuantas = Number(((await pedido).postDataJSON() as { questionCount: number }).questionCount)
  expect(cuantas).toBeGreaterThan(1)
  await responderUna(page)
  await page.waitForFunction(([k]) => (window.localStorage.getItem(k) ?? '').includes('"firma"'), [claveDelBorrador(invitadaId, materia)])
  return cuantas
}

/** La docente las tiene en su grupo y las une por la ruta real («unir»): A pasa a B. */
async function unirPorLaDocente(sql: Sql, browser: import('@playwright/test').Browser, docenteId: string, a: string, b: string, nombre: string) {
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${docenteId}, ${`${docenteId}@staging.invalid`}, 'Docente Ficticia L54 cadena', 'DOCENTE', true, 'curso', NOW(), NOW())`
  const [programa] = (await sql`INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units)
                                VALUES (${docenteId}, ${`${PREFIJO}${nombre} ${SUFIJO}`}, '{}'::jsonb, '[]'::jsonb) RETURNING id`) as { id: number }[]
  const [grupo] = (await sql`INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status)
                             VALUES (${docenteId}, ${programa.id}, ${`${PREFIJO}${nombre} ${SUFIJO}`}, ${`L4${Math.random().toString(36).slice(2, 6).toUpperCase()}`}, 'open') RETURNING id`) as { id: number }[]
  const miembro = async (userId: string, quien: string) =>
    Number(((await sql`INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status)
                       VALUES (${grupo.id}, ${userId}, ${quien}, false, 'active') RETURNING id`) as { id: number }[])[0].id)
  const miembroA = await miembro(a, `${PREFIJO}A`)
  const miembroB = await miembro(b, `${PREFIJO}B`)
  const docente = await contextoDeAlumna(browser)
  await entrarConId(docente.page, docenteId)
  const union = await docente.page.request.post('/api/teacher/duplicados', { data: { accion: 'unir', classroomId: Number(grupo.id), viejoMemberId: miembroB, nuevoMemberId: miembroA } })
  expect(union.status()).toBe(200)
  await docente.ctx.close()
}

/** Entra con la cuenta en el mismo navegador (la cookie de invitada sigue), vuelve a la portada y devuelve lo que contestó el reclamo. */
async function entrarConLaCuentaYReclamar(page: Page, cuentaId: string) {
  await entrarConId(page, cuentaId)
  const reclamo = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/student/guest/claim' && r.request().method() === 'POST', { timeout: 120_000 })
  await page.goto(`/i/${INSTITUTO_SLUG}`, { timeout: 120_000 })
  const respuesta = await reclamo
  expect(respuesta.status()).toBe(200)
  const cuerpo = (await respuesta.json()) as { claimed: boolean; movedResults: number; borradores: { de: string[]; materias?: Record<string, number> } }
  expect(cuerpo.claimed).toBe(true)
  await expect(contenido(page).getByRole('status').getByText(TRASPASO_DE_INVITADO.titulo, { exact: true })).toBeVisible({ timeout: 60_000 })
  return cuerpo
}

/** Retoma el cuestionario en la materia de la cuenta y lo termina: se guarda, sin 400. */
async function terminarElDiagnostico(page: Page, materia: number, cuantas: number) {
  const rechazos: string[] = []
  page.on('response', (r) => {
    const ruta = new URL(r.url()).pathname
    if (/\/api\/autodidacta\/\d+\/(uso|resultados)$/.test(ruta) && r.status() >= 400) rechazos.push(`${r.status()} ${ruta}`)
  })
  const guardado = page.waitForResponse((r) => new URL(r.url()).pathname === `/api/autodidacta/${materia}/resultados` && r.request().method() === 'POST', { timeout: 300_000 })
  await page.goto(`/autodidacta/${materia}`, { timeout: 120_000 })
  await page.getByRole('button', { name: CUESTIONARIO_EMPEZADO.seguir, exact: true }).click()
  // Hasta la pantalla de resultados (la respuesta del guardado puede llegar después de que ya se dibujó).
  const fin = page.getByRole('link', { name: 'Ver mi plan' })
  for (let i = 0; i <= cuantas; i++) {
    await page.getByRole('radio').first().or(page.getByRole('button', { name: /^(Siguiente|Ver resultados)$/ })).or(fin).filter({ visible: true }).first().waitFor()
    if (await fin.isVisible()) break
    await responderUna(page)
  }
  expect((await guardado).status()).toBe(200)
  expect(rechazos).toEqual([])
}

test('traspaso · la invitada deja el diagnóstico a medias, entra con su cuenta, lo termina y se guarda', async ({ browser }) => {
  test.setTimeout(600_000)
  const sql = await sqlPromesa
  // El nombre empieza igual que el de la invitada: el traspaso sale solo, sin preguntar (CZ1).
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${CUENTA_ID}, ${`${CUENTA_ID}@staging.invalid`}, ${`${PREFIJO}Cuenta ${SUFIJO}`}, 'ALUMNO', true, NULL, NOW(), NOW())`

  // La cuenta ya tenía la materia: la de la invitada va a quedar archivada.
  const antes = await contextoDeAlumna(browser)
  await entrarConId(antes.page, CUENTA_ID)
  await abrirLaMateria(antes.page)
  const materiaDeLaCuenta = await materiaDeLaUrl(antes.page)
  await antes.ctx.close()

  // La invitada entra al portal, practica, empieza el diagnóstico, contesta una y se va.
  const { ctx, page } = await contextoDeAlumna(browser)
  const { id: invitadaId, materia: materiaDeLaInvitada } = await entrarComoInvitada(sql, page, INVITADA)
  expect(materiaDeLaInvitada).not.toBe(materiaDeLaCuenta)
  await sembrarPractica(sql, invitadaId, materiaDeLaInvitada)
  const cuantas = await dejarElDiagnosticoAMedias(page, invitadaId, materiaDeLaInvitada)

  const cuerpo = await entrarConLaCuentaYReclamar(page, CUENTA_ID)
  expect(cuerpo.movedResults).toBe(1)
  expect(cuerpo.borradores.materias, 'json_object_agg: de la materia de la invitada a la de la cuenta').toEqual({ [materiaDeLaInvitada]: materiaDeLaCuenta })
  await page.waitForFunction(([vieja, nueva]) => window.localStorage.getItem(vieja) === null && window.localStorage.getItem(nueva) !== null, [claveDelBorrador(invitadaId, materiaDeLaInvitada), claveDelBorrador(CUENTA_ID, materiaDeLaCuenta)])

  await terminarElDiagnostico(page, materiaDeLaCuenta, cuantas)

  const [r] = (await sql`SELECT COUNT(*)::int AS n, COUNT(*) FILTER (WHERE tipo = 'diagnostico')::int AS d
                         FROM autodidacta_resultados WHERE user_id = ${CUENTA_ID} AND program_id = ${materiaDeLaCuenta}`) as { n: number; d: number }[]
  expect(r, 'la práctica de la invitada y el diagnóstico, en la materia de la cuenta').toEqual({ n: 2, d: 1 })
  // El mismo diagnóstico se cobra una sola vez: el uso de la invitada se mudó a la materia de la cuenta.
  const usos = (await sql`SELECT program_id FROM autodidacta_usos WHERE user_id = ${CUENTA_ID} AND tipo = 'diagnostico'`) as { program_id: number }[]
  expect(usos.map((u) => Number(u.program_id))).toEqual([materiaDeLaCuenta])

  // Dos materias ACTIVAS y la misma hora: cada una cobra la suya y ninguna se queda con el uso de la otra.
  const [otro] = (await sql`
    SELECT p.slug FROM programas_compartidos p JOIN instituciones i ON i.id = p.institucion_id
    WHERE i.slug = ${INSTITUTO_SLUG} AND p.estado = 'publicado' AND p.nombre <> ${MATERIA_DEL_PORTAL} ORDER BY p.id LIMIT 1
  `) as { slug: string }[]
  const alta = await page.request.post(`/api/i/${INSTITUTO_SLUG}/materias`, { data: { programa: otro.slug } })
  expect(alta.status()).toBe(200)
  const otraMateria = Number(((await alta.json()) as { id: number }).id)
  const [{ ms }] = (await sql`SELECT (extract(epoch FROM creado_el) * 1000)::bigint AS ms FROM autodidacta_usos WHERE user_id = ${CUENTA_ID} AND tipo = 'diagnostico'`) as { ms: string }[]
  const cobro = await cobroFirmado(CUENTA_ID, otraMateria, Number(ms))
  const segundo = await page.request.post(`/api/autodidacta/${otraMateria}/uso`, { data: cobro })
  expect(await segundo.json()).toEqual({ ok: true, cobrado: true })
  const dos = (await sql`SELECT program_id FROM autodidacta_usos WHERE user_id = ${CUENTA_ID} AND tipo = 'diagnostico'`) as { program_id: number }[]
  expect(dos.map((u) => Number(u.program_id)).sort((a, b) => a - b)).toEqual([materiaDeLaCuenta, otraMateria].sort((a, b) => a - b))
  await ctx.close()
})

test('cadena · A se une a B, B entra con su cuenta y el diagnóstico de A se termina con un solo uso', async ({ browser }) => {
  test.setTimeout(600_000)
  const sql = await sqlPromesa
  const cuentaId = `${PREFIJO}${SUFIJO}-cu2`
  const docenteId = `${PREFIJO}${SUFIJO}-do2`
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${cuentaId}, ${`${cuentaId}@staging.invalid`}, ${`${PREFIJO}Cuenta dos ${SUFIJO}`}, 'ALUMNO', true, NULL, NOW(), NOW())`

  // La cuenta ya tenía la materia.
  const antes = await contextoDeAlumna(browser)
  await entrarConId(antes.page, cuentaId)
  await abrirLaMateria(antes.page)
  const materiaDeLaCuenta = await materiaDeLaUrl(antes.page)
  await antes.ctx.close()

  // A deja el diagnóstico a medias; B es otra entrada de la misma persona, con la misma materia y una práctica.
  const a = await contextoDeAlumna(browser)
  const invitadaA = await entrarComoInvitada(sql, a.page, `${PREFIJO}inv-${SUFIJO}-a`)
  const cuantas = await dejarElDiagnosticoAMedias(a.page, invitadaA.id, invitadaA.materia)
  const b = await contextoDeAlumna(browser)
  const invitadaB = await entrarComoInvitada(sql, b.page, `${PREFIJO}inv-${SUFIJO}-b`)
  await sembrarPractica(sql, invitadaB.id, invitadaB.materia)
  await b.ctx.close()

  // La docente las une por la ruta real: A pasa a B y su materia, repetida, queda archivada.
  await unirPorLaDocente(sql, browser, docenteId, invitadaA.id, invitadaB.id, 'Cadena')
  const [archivada] = (await sql`SELECT user_id, status FROM teacher_programs WHERE id = ${invitadaA.materia}`) as { user_id: string; status: string }[]
  expect(archivada).toEqual({ user_id: invitadaB.id, status: 'archived' })

  // En el navegador de A (su cookie ahora sigue hasta B) entra con la cuenta.
  const cuerpo = await entrarConLaCuentaYReclamar(a.page, cuentaId)
  expect(cuerpo.borradores.de).toEqual([invitadaA.id, invitadaB.id])
  expect(cuerpo.borradores.materias).toEqual({ [invitadaA.materia]: materiaDeLaCuenta, [invitadaB.materia]: materiaDeLaCuenta })
  const [cadena] = (await sql`SELECT (SELECT claimed_by_user_id FROM users WHERE id = ${invitadaA.id}) AS a, (SELECT claimed_by_user_id FROM users WHERE id = ${invitadaB.id}) AS b`) as { a: string; b: string }[]
  expect(cadena).toEqual({ a: invitadaB.id, b: cuentaId })

  await terminarElDiagnostico(a.page, materiaDeLaCuenta, cuantas)

  const [r] = (await sql`SELECT COUNT(*) FILTER (WHERE tipo = 'diagnostico')::int AS d
                         FROM autodidacta_resultados WHERE user_id = ${cuentaId} AND program_id = ${materiaDeLaCuenta}`) as { d: number }[]
  expect(r.d).toBe(1)
  const usos = (await sql`SELECT program_id FROM autodidacta_usos WHERE user_id = ${cuentaId} AND tipo = 'diagnostico'`) as { program_id: number }[]
  expect(usos.map((u) => Number(u.program_id))).toEqual([materiaDeLaCuenta])
  await a.ctx.close()
})

test('C667 · las prácticas de A no se quedan en la materia archivada: ni al unir ni al entrar con la cuenta', async ({ browser }) => {
  test.setTimeout(600_000)
  const sql = await sqlPromesa
  const cuentaId = `${PREFIJO}${SUFIJO}-cu3`
  await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
            VALUES (${cuentaId}, ${`${cuentaId}@staging.invalid`}, ${`${PREFIJO}Cuenta tres ${SUFIJO}`}, 'ALUMNO', true, NULL, NOW(), NOW())`

  const a = await contextoDeAlumna(browser)
  const invitadaA = await entrarComoInvitada(sql, a.page, `${PREFIJO}inv-${SUFIJO}-c`)
  await sembrarPractica(sql, invitadaA.id, invitadaA.materia)
  const b = await contextoDeAlumna(browser)
  const invitadaB = await entrarComoInvitada(sql, b.page, `${PREFIJO}inv-${SUFIJO}-d`)
  await b.ctx.close()
  await unirPorLaDocente(sql, browser, `${PREFIJO}${SUFIJO}-do3`, invitadaA.id, invitadaB.id, 'C667')

  const resultados = async (usuario: string) =>
    ((await sql`SELECT program_id, movido_de FROM autodidacta_resultados WHERE user_id = ${usuario} ORDER BY id`) as { program_id: number; movido_de: number | null }[])
      .map((r) => [Number(r.program_id), r.movido_de === null ? null : Number(r.movido_de)])
  // Al unir: la práctica de A está en la materia de B, con de dónde vino.
  expect(await resultados(invitadaB.id)).toEqual([[invitadaB.materia, invitadaA.materia]])

  // Como lo dejaba una unión anterior a C667: una práctica en la materia archivada. Al entrar con la cuenta, también llega.
  await sembrarPractica(sql, invitadaB.id, invitadaA.materia)
  const cuerpo = await entrarConLaCuentaYReclamar(a.page, cuentaId)
  expect(cuerpo.movedResults).toBe(2)
  // La cuenta no tenía la materia: la de B pasa a ser la suya, con las dos prácticas.
  expect(await resultados(cuentaId)).toEqual([[invitadaB.materia, invitadaA.materia], [invitadaB.materia, invitadaA.materia]])
  await a.ctx.close()
})
