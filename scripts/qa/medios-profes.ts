/**
 * AU1 · Medios de /profes: capturas WebP y reel.mp4 de MaestrIA, con Playwright contra
 * la dirección de --base (dev server de STAGING: `npm run dev:staging`). IA SIEMPRE simulada
 * (page/context.route de /api/generate-quiz): USD 0. Datos 100 % ficticios.
 *
 *   cd <worktree> && npx tsx scripts/qa/medios-profes.ts --base=http://localhost:3100 [--limpiar] [--salida=public/profes]
 *
 * Sin `--env` va a staging (es lo único que acepta).
 *
 * Qué hace:
 *   1. crea una docente `eqa-au1-doc-<sufijo>` (@staging.invalid, plan pago nivel 3, ya registrada)
 *   2. crea su materia (Matemática, 2.º año, plan oficial) por la interfaz
 *   3. agrega 4 alumnos particulares (API) con examen próximo y los hace entrar por el link (4 contextos)
 *   4. genera, guarda y manda una primera tarea; dos alumnos la hacen (uno pide pista)  ->  para-hoy.webp
 *   5. REEL (contexto con recordVideo, 1280x720): generar -> revisar (revision.webp) -> Listo: guardar ->
 *      Mandar la tarea -> los alumnos responden -> seguimiento en vivo (en-vivo.webp)  ->  reel.mp4 + reel-poster.webp
 *   6. borra TODO lo que creó (siempre, también si algo falla). `--limpiar` sólo borra restos (`eqa-au1-*`).
 */
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- script de QA fuera del build; el nocheck cubre todo el archivo y no tiene equivalente con expect-error
// @ts-nocheck — script de QA con Playwright y SQL dinámicos; se corre con tsx, no entra en el build.
import { createRequire } from 'node:module'
import { mkdirSync, rmSync, statSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { resolveDbTarget } from '../lib/db-target'

const RAIZ = process.cwd()
const req = createRequire(path.join(RAIZ, 'package.json'))
const { chromium } = req('playwright')
const sharp = req('sharp')

const BASE = process.argv.find((a) => a.startsWith('--base='))?.slice(7) ?? ''
if (!BASE) {
  console.error('Falta --base=<dirección>: se pide siempre, no hay valor por defecto (:3000 solo si lo escribís).')
  process.exit(1)
}
const SALIDA = path.resolve(RAIZ, (process.argv.find((a) => a.startsWith('--salida=')) ?? '--salida=public/profes').slice(9))
const TMP = process.env.AU1_TMP ?? path.join(RAIZ, '.au1-tmp')
const SUFIJO = Date.now().toString(36)
const PREFIJO_ID = 'eqa-au1-'
const DOCENTE_ID = `${PREFIJO_ID}doc-${SUFIJO}`
const MATERIA = 'Matemática 2.º año'
const CANTIDAD = 6
const ALUMNOS = [
  { nombre: 'Valentina Ríos', dias: 4 },
  { nombre: 'Tomás Acosta', dias: 2 },
  { nombre: 'Camila Ferreyra', dias: 9 },
  { nombre: 'Joaquín Medina', dias: 12 },
]
const log = (...a) => console.log(`[${((Date.now() - T0) / 1000).toFixed(1)}s]`, ...a)
const T0 = Date.now()
const pausa = (ms) => new Promise((r) => setTimeout(r, ms))

// ── La IA simulada: seis preguntas de matemática de secundario, bien escritas ───────────────
const PREGUNTAS = [
  { topicName: 'Ecuaciones de primer grado', question: 'Resolvé la ecuación 3x − 7 = 11.', options: ['x = 4', 'x = 6', 'x = 18', 'x = −6'], correctAnswer: 1, explanation: 'Se suma 7 en los dos miembros: 3x = 18. Después se divide por 3 y queda x = 6.' },
  { topicName: 'Función lineal', question: '¿Cuál es la pendiente de la recta y = −2x + 5?', options: ['−2', '2', '5', '−5/2'], correctAnswer: 0, explanation: 'En y = mx + b, la pendiente es m, el número que multiplica a x. Acá m = −2.' },
  { topicName: 'Teorema de Pitágoras', question: 'Un triángulo rectángulo tiene catetos de 6 cm y 8 cm. ¿Cuánto mide la hipotenusa?', options: ['14 cm', '12 cm', '10 cm', '48 cm'], correctAnswer: 2, explanation: 'h² = 6² + 8² = 36 + 64 = 100, entonces h = 10 cm.' },
  { topicName: 'Factorización', question: 'Factorizá la expresión x² − 9.', options: ['(x − 3)²', '(x + 3)²', '(x − 9)(x + 1)', '(x − 3)(x + 3)'], correctAnswer: 3, explanation: 'Es una diferencia de cuadrados: a² − b² = (a − b)(a + b), con a = x y b = 3.' },
  { topicName: 'Funciones', question: 'Si f(x) = 2x² − 3, ¿cuánto vale f(3)?', options: ['9', '15', '21', '33'], correctAnswer: 1, explanation: 'f(3) = 2 · 3² − 3 = 2 · 9 − 3 = 18 − 3 = 15.' },
  { topicName: 'Porcentajes', question: '¿Cuánto es el 20 % de 450?', options: ['9', '45', '90', '225'], correctAnswer: 2, explanation: 'El 20 % es 20/100 = 0,2, y 0,2 · 450 = 90.' },
].map((p, i) => ({ id: `au1-q${i + 1}`, type: 'multiple_choice', topic: `au1-t${i + 1}`, ...p }))
const CORRECTAS = PREGUNTAS.map((p) => p.correctAnswer)

/** Oculta lo que sólo existe en desarrollo (la «N» de Next, «Compiling…») y el botón flotante de reportes. */
const OCULTAR = 'nextjs-portal, next-route-announcer, [data-recorrido="reportar"], [aria-label="Reportar un problema"], [aria-label*="Algo no anduvo"] { display: none !important; }'
async function ocultarAvisosDeDesarrollo(contexto) {
  // Con una hoja construida (la CSP de la app no deja <style> en línea).
  await contexto.addInitScript((css) => {
    const hoja = new CSSStyleSheet()
    hoja.replaceSync(css)
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, hoja]
  }, OCULTAR)
}

async function simularGeneracion(contexto) {
  // El resto de las rutas de IA se cortan: nada de esto gasta.
  await contexto.route(/\/api\/(explain-error|quiz\/(grade-short-answer|pista|revancha)|curriculum\/parse-program|ayuda\/como-hago)/, (r) => r.abort())
  await contexto.route('**/api/generate-quiz', async (ruta) => {
    const preguntas = PREGUNTAS.slice(0, CANTIDAD)
    const acepta = (ruta.request().headers()['accept'] ?? '').toLowerCase()
    if (acepta.includes('application/x-ndjson')) {
      const lineas = [
        { tipo: 'inicio', total: preguntas.length },
        ...preguntas.map((pregunta, indice) => ({ tipo: 'pregunta', id: pregunta.id, indice, pregunta })),
        { tipo: 'fin', recibidas: preguntas.length, faltan: 0 },
      ]
      await ruta.fulfill({ status: 200, contentType: 'application/x-ndjson', body: lineas.map((l) => `${JSON.stringify(l)}\n`).join('') })
      return
    }
    await ruta.fulfill({ json: { questions: preguntas } })
  })
}

// ── Base de staging (se niega a tocar otra cosa) ───────────────────────────────────────────
async function sqlDeStaging() {
  // Siempre por resolveDbTarget (scripts/lib/db-target.ts), con --env=staging exigido.
  if (!process.argv.some((a) => a.startsWith('--env=')) && !process.env.DB_TARGET) process.argv.push('--env=staging')
  const { sql, environment } = await resolveDbTarget({ action: 'medios de /profes (AU1)' })
  if (environment !== 'staging') throw new Error('Sólo contra una base marcada staging')
  return sql
}

async function borrar(sql, ids) {
  for (const id of ids) {
    await sql`DELETE FROM users WHERE is_guest = true AND id IN (
      SELECT m.user_id FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id WHERE c.teacher_id = ${id})`.catch(() => {})
    await sql`DELETE FROM teacher_programs WHERE user_id = ${id}`.catch(() => {})
    await sql`DELETE FROM users WHERE id = ${id}`.catch(() => {})
  }
}

async function restos(sql) {
  const filas = await sql`SELECT id FROM users WHERE id LIKE ${PREFIJO_ID + '%'}`
  return filas.map((f) => f.id)
}

// ── Utilidades de navegador ─────────────────────────────────────────────────────────────────
async function entrarConId(contexto, userId) {
  const { csrfToken } = await (await contexto.request.get(`${BASE}/api/auth/csrf`)).json()
  const res = await contexto.request.post(`${BASE}/api/auth/callback/dev`, { form: { csrfToken, userId, callbackUrl: '/' } })
  if (!res.ok()) throw new Error('El ingreso de desarrollo sólo existe con `npm run dev:staging`')
}

async function esperar(loc, ms = 30_000) {
  await loc.first().waitFor({ state: 'visible', timeout: ms })
}

async function webp(pagina, destino, { clip, calidad = 80, ancho = 1280 } = {}) {
  const buf = await pagina.screenshot({ type: 'png', ...(clip ? { clip } : {}) })
  const meta = await sharp(buf).metadata()
  let img = sharp(buf)
  if (meta.width > ancho) img = img.resize({ width: ancho })
  let q = calidad
  let out = await img.webp({ quality: q, effort: 6 }).toBuffer()
  while (out.length > 200 * 1024 && q > 55) {
    q -= 5
    out = await sharp(buf).resize({ width: Math.min(meta.width, ancho) }).webp({ quality: q, effort: 6 }).toBuffer()
  }
  await sharp(out).toFile(destino)
  await variantes(destino)
  log(`${path.basename(destino)}: ${(out.length / 1024).toFixed(0)} KB (calidad ${q})`)
}

/** L60-2 · Las versiones de 640 y 960 que ofrece el `srcSet` de /profes, a partir de la captura ya guardada. */
async function variantes(destino) {
  for (const ancho of [640, 960]) {
    await sharp(destino).resize({ width: ancho }).webp({ quality: 80, effort: 6 }).toFile(destino.replace('.webp', `-${ancho}.webp`))
  }
}

/** Crea la materia por el asistente (plan oficial de Matemática, 2.º año de secundaria). */
async function crearMateria(page) {
  await page.goto(`${BASE}/teacher?seccion=materias`)
  await page.getByRole('button', { name: 'Crear materia' }).first().click()
  const d = page.getByRole('dialog', { name: 'Crear materia' })
  await d.getByRole('button', { name: /Nivel Secundario/ }).click()
  await d.getByRole('button', { name: '2do Año' }).click()
  await d.getByRole('button', { name: 'Continuar' }).click()
  await d.getByRole('button', { name: 'Matemática', exact: true }).click()
  await d.getByRole('textbox', { name: 'Nombre de la materia' }).fill(MATERIA)
  await d.getByRole('button', { name: 'Continuar' }).click()
  await d.getByRole('button', { name: 'No, elegir del plan oficial' }).click()
  await d.getByRole('button', { name: /Sumar toda la unidad: / }).first().click()
  await d.getByRole('button', { name: 'Continuar' }).click()
  await d.getByRole('textbox', { name: 'Tu metodología de enseñanza' }).fill('Ejercicios graduales, con un ejemplo resuelto antes de cada tema.')
  await d.getByRole('button', { name: 'Crear materia' }).click()
  await d.waitFor({ state: 'hidden', timeout: 60_000 })
  await esperar(page.getByText(MATERIA, { exact: true }))
}

/** Generar -> revisar -> guardar. `alRevisar` corre con la revisión a la vista. */
async function generarYGuardar(page, { alRevisar, alTarjeta, ritmo = 0 } = {}) {
  await page.goto(`${BASE}/teacher?seccion=materias`)
  const tarjeta = page.locator('div').filter({ has: page.getByText(MATERIA, { exact: true }) }).filter({ has: page.getByRole('button', { name: 'Crear tarea' }) }).last()
  await esperar(tarjeta)
  alTarjeta?.()
  await pausa(ritmo)
  await tarjeta.getByRole('button', { name: 'Crear tarea' }).click()
  await pausa(ritmo)
  await page.getByRole('button', { name: /Unidad 1:/ }).first().click()
  await pausa(ritmo)
  await page.getByRole('button', { name: /^Generar la tarea/ }).click()
  await pausa(ritmo)
  await page.getByRole('radio', { name: /^(Ejercicios|Examen práctico|Práctico:)/ }).first().click()
  await page.getByRole('spinbutton', { name: 'Cantidad de preguntas' }).fill(String(CANTIDAD))
  await pausa(ritmo)
  await page.getByRole('button', { name: new RegExp(`^Generar ${CANTIDAD} preguntas`) }).click()
  await page.getByRole('heading', { name: `Revisá y aprobá (${CANTIDAD})` }).waitFor({ timeout: 60_000 })
  const guardar = page.getByRole('button', { name: 'Listo: guardar' })
  await guardar.waitFor({ state: 'visible', timeout: 60_000 })
  await page.waitForFunction(() => !document.body.innerText.includes('Armando la pregunta'), null, { timeout: 30_000 })
  if (alRevisar) await alRevisar()
  await guardar.click()
  await page.getByRole('button', { name: 'Mandar la tarea', exact: true }).waitFor({ timeout: 60_000 })
}

async function mandarLaTarea(page, ritmo = 0) {
  await pausa(ritmo)
  await page.getByRole('button', { name: 'Mandar la tarea', exact: true }).click()
  const mandar = page.getByRole('dialog', { name: 'Mandar la tarea' })
  await mandar.waitFor({ timeout: 30_000 })
  await pausa(ritmo)
  // AC2: nada se manda sin aprobar. Si el diálogo lo pide, se revisa, se aprueba y se vuelve a mandar.
  const faltaAprobar = page.locator('[data-falta-aprobar]')
  const boton = page.getByRole('dialog', { name: 'Mandar la tarea' }).getByRole('button', { name: 'Mandar la tarea' })
  await faltaAprobar.or(boton).first().waitFor({ timeout: 30_000 })
  if (await faltaAprobar.isVisible()) {
    await faltaAprobar.getByRole('link').or(faltaAprobar.getByRole('button', { name: /aprob/i })).first().click()
    await page.getByRole('button', { name: 'Aprobar y mandar', exact: true }).click({ timeout: 60_000 })
    const igual = page.locator('[data-confirmar-sin-revisar]').getByRole('button', { name: /mandar/i })
    if (await igual.isVisible({ timeout: 3_000 }).catch(() => false)) await igual.click()
    await boton.waitFor({ timeout: 60_000 })
  }
  await pausa(ritmo)
  await boton.click()
  await page.getByText(/La tarea ya está (en|para) /).first().waitFor({ timeout: 60_000 })
  await pausa(ritmo)
}

/** Un alumno invitado entra por el link y toca «Soy …». */
async function alumnoEntra(contexto, codigo, nombre) {
  const pagina = await contexto.newPage()
  await pagina.goto(`${BASE}/aula/${codigo}`)
  await pagina.getByRole('button', { name: new RegExp(`^Soy ${nombre}`) }).click()
  await pagina.waitForURL(/\/aulas/, { timeout: 60_000 })
  // El diálogo de la primera vez tapa la pantalla.
  if (await pagina.locator('[data-primera-vez="true"]').first().waitFor({ timeout: 5_000 }).then(() => true, () => false)) await pagina.keyboard.press('Escape')
  return pagina
}

async function empezarTarea(pagina, indiceDeLaTarea = 0) {
  await pagina.goto(`${BASE}/aulas`)
  const botones = pagina.getByRole('button', { name: 'Empezar tarea' })
  await botones.nth(indiceDeLaTarea).waitFor({ timeout: 30_000 })
  await botones.nth(indiceDeLaTarea).click()
}

/** Responde la pregunta `numero` (1..N): bien o mal según `bien`. */
async function responder(pagina, numero, bien) {
  await pagina.getByText(new RegExp(`^${numero}/${CANTIDAD}$`)).waitFor({ timeout: 30_000 })
  const idx = bien ? CORRECTAS[numero - 1] : (CORRECTAS[numero - 1] + 1) % 4
  await pagina.getByRole('radio').nth(idx).click()
  const verificar = pagina.getByRole('button', { name: /^Verificar/ })
  if (await verificar.isVisible({ timeout: 1_500 }).catch(() => false)) await verificar.click()
  const siguiente = pagina.getByRole('button', { name: /^(Siguiente|Ver resultados|Terminar)/ }).first()
  await siguiente.waitFor({ timeout: 15_000 }).catch(async (error) => {
    // Qué había en pantalla cuando no apareció.
    await pagina.screenshot({ path: path.join(TMP, 'responder.png') })
    log('botones', await pagina.getByRole('button').allInnerTexts())
    throw error
  })
  await siguiente.click()
}

async function resolver(pagina, resultados) {
  for (let i = 0; i < resultados.length; i++) await responder(pagina, i + 1, resultados[i])
  // Si terminó la tarea, espera a que el intento quede guardado.
  if (resultados.length === CANTIDAD) await pagina.getByText('Guardado', { exact: true }).waitFor({ timeout: 60_000 })
}

/** Escribe pistas pedidas (tabla 063) para un alumno en preguntas de una tarea (intento 1). */
async function anotarPistas(sql, userId, assignmentId, preguntasIds) {
  for (const q of preguntasIds) {
    await sql`INSERT INTO pistas_en_tareas (user_id, assignment_id, intento_clave, question_id)
      VALUES (${userId}, ${assignmentId}, 1, ${q}) ON CONFLICT DO NOTHING`
  }
}

async function idDelInvitado(pagina) {
  return (await (await pagina.request.get(`${BASE}/api/student/viewer`)).json()).id
}

// ── Principal ───────────────────────────────────────────────────────────────────────────────
async function main() {
  const sql = await sqlDeStaging()
  if (process.argv.includes('--limpiar')) {
    const ids = await restos(sql)
    await borrar(sql, ids)
    console.log('Restos borrados:', ids.length, '→ quedan', (await restos(sql)).length)
    return
  }
  mkdirSync(SALIDA, { recursive: true })
  rmSync(TMP, { recursive: true, force: true })
  mkdirSync(TMP, { recursive: true })
  const navegador = await chromium.launch()
  const contextosDeAlumnos = []
  const opciones = { locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' }
  let videoCrudo = null
  const marcas = {}
  try {
    await sql`INSERT INTO users (id, email, name, role, is_onboarded, modalidad, created_at, updated_at)
      VALUES (${DOCENTE_ID}, ${`${DOCENTE_ID}@staging.invalid`}, 'Carolina Duarte', 'DOCENTE', true, 'particular', NOW(), NOW())`
    await sql`UPDATE users SET plan_nivel = 3, plan_vence_el = NOW() + INTERVAL '90 days' WHERE id = ${DOCENTE_ID}`

    // ── Preparación (sin video) ───────────────────────────────────────────────────────────
    const ctx = await navegador.newContext({ ...opciones, viewport: { width: 1280, height: 800 } })
    await simularGeneracion(ctx)
    await ocultarAvisosDeDesarrollo(ctx)
    await entrarConId(ctx, DOCENTE_ID)
    const page = await ctx.newPage()
    await page.addLocatorHandler(page.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => b.click())
    await page.goto(`${BASE}/teacher`)
    await esperar(page.getByRole('heading', { name: /Hoy/ }), 60_000)
    log('docente adentro')
    await crearMateria(page)
    log('materia creada')
    const [{ id: materiaId }] = await sql`SELECT id FROM teacher_programs WHERE user_id = ${DOCENTE_ID} LIMIT 1`

    const hoy = new Date()
    const aFecha = (dias) => {
      const f = new Date(hoy.getTime() + dias * 86400_000)
      return f.toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })
    }
    let codigo = ''
    for (const a of ALUMNOS) {
      const res = await ctx.request.post(`${BASE}/api/teacher/alumnos`, {
        data: { nombre: a.nombre, nivel: 'Secundario', grado: '2do Año', materia: { tipo: 'existente', id: materiaId }, preparacion: { tipo: 'parcial_final', fecha: aFecha(a.dias) } },
      })
      const cuerpo = await res.json()
      if (!res.ok()) throw new Error(`alta de ${a.nombre}: ${JSON.stringify(cuerpo)}`)
      codigo = cuerpo.grupo?.join_code ?? cuerpo.grupo?.joinCode ?? codigo
    }
    if (!codigo) [{ join_code: codigo }] = await sql`SELECT join_code FROM classrooms WHERE teacher_id = ${DOCENTE_ID} LIMIT 1`
    const [{ id: grupoId }] = await sql`SELECT id FROM classrooms WHERE teacher_id = ${DOCENTE_ID} LIMIT 1`
    log('alumnos agregados; grupo', grupoId, codigo)

    // Los cuatro entran por su link (un contexto cada uno)
    const alumnos = []
    for (const a of ALUMNOS) {
      const c = await navegador.newContext({ ...opciones, viewport: { width: 390, height: 844 } })
      contextosDeAlumnos.push(c)
      const p = await alumnoEntra(c, codigo, a.nombre)
      alumnos.push({ ...a, pagina: p, userId: await idDelInvitado(p) })
    }
    log('alumnos adentro')

    // Primera tarea (con la revisión fotografiada en una ventana más alta: se ven tres preguntas)
    await generarYGuardar(page, {
      alRevisar: async () => {
        await page.setViewportSize({ width: 1280, height: 1100 })
        await pausa(800)
        await page.evaluate(() => window.scrollTo(0, 205))
        await pausa(600)
        await webp(page, path.join(SALIDA, 'revision.webp'))
        await page.setViewportSize({ width: 1280, height: 800 })
      },
    })
    await mandarLaTarea(page)
    await page.keyboard.press('Escape')
    log('tarea 1 mandada')
    const [{ id: tarea1 }] = await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${grupoId} ORDER BY id DESC LIMIT 1`
    // Valentina y Joaquín la hacen (ella pide una pista); Tomás y Camila todavía no.
    const [valentina, tomas, camila, joaquin] = alumnos
    await empezarTarea(valentina.pagina)
    await resolver(valentina.pagina, [true, true, false, true, true, true])
    await empezarTarea(joaquin.pagina)
    await resolver(joaquin.pagina, [true, true, true, true, true, true])
    await anotarPistas(sql, valentina.userId, tarea1, [PREGUNTAS[2].id])
    // Ellos dos además practicaron por su cuenta esta semana (un intento sin tarea, como el de «practicar»).
    for (const [al, buenas] of [[valentina, 7], [joaquin, 6]]) {
      await sql`INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, duration_seconds, started_at, completed_at, classroom_id)
        SELECT user_id, subject, mode, topics, 10, ${buenas}, ${10 - buenas}, ${buenas * 10}, true, 420, NOW() - INTERVAL '2 days 10 minutes', NOW() - INTERVAL '2 days', classroom_id
        FROM quiz_attempts WHERE user_id = ${al.userId} AND assignment_id = ${tarea1} LIMIT 1`
    }
    // Las invitaciones de los alumnos que entraron se quedan anotadas (así la profe los ve como particulares, no como un curso).
    for (const a of ALUMNOS) await sql`INSERT INTO classroom_invitations (classroom_id, nombre) VALUES (${grupoId}, ${a.nombre})`
    log('tarea 1 hecha por dos; práctica propia anotada')

    // ── para-hoy.webp ──────────────────────────────────────────────────────────────────────
    await page.goto(`${BASE}/teacher`)
    await esperar(page.locator('[data-inicio-docente]'), 60_000)
    await esperar(page.locator('[data-esta-semana]'), 60_000)
    const ahoraNo = page.getByRole('button', { name: 'Ahora no', exact: true })
    if (await ahoraNo.isVisible({ timeout: 1500 }).catch(() => false)) await ahoraNo.click()
    const gracias = page.getByRole('button', { name: 'Gracias', exact: true })
    if (await gracias.isVisible({ timeout: 1500 }).catch(() => false)) await gracias.click()
    await pausa(1500)
    await page.screenshot({ path: path.join(TMP, 'hoy-completa.png'), fullPage: true })
    log('captura de Hoy hecha')

    // ── Reel (con video) ───────────────────────────────────────────────────────────────────
    const ctxV = await navegador.newContext({ ...opciones, viewport: { width: 1280, height: 720 }, recordVideo: { dir: TMP, size: { width: 1280, height: 720 } } })
    await simularGeneracion(ctxV)
    await ocultarAvisosDeDesarrollo(ctxV)
    await entrarConId(ctxV, DOCENTE_ID)
    const pv = await ctxV.newPage()
    await pv.addLocatorHandler(pv.getByRole('button', { name: 'Empezar los 30 días' }), async (b) => b.click())
    const tv0 = Date.now()
    const t = (n) => { marcas[n] = (Date.now() - tv0) / 1000 }
    await pv.goto(`${BASE}/teacher?seccion=materias`)
    await generarYGuardar(pv, {
      ritmo: 550,
      alTarjeta: () => t('inicio'),
      alRevisar: async () => {
        t('revision')
        await pausa(2300)
      },
    })
    await mandarLaTarea(pv, 650)
    t('mandada')
    await pausa(1300)
    await pv.keyboard.press('Escape')
    const [{ id: tarea2 }] = await sql`SELECT id FROM classroom_assignments WHERE classroom_id = ${grupoId} ORDER BY id DESC LIMIT 1`
    // Los cuatro alumnos empiezan la tarea nueva en paralelo (la nueva es la primera de la lista).
    const avance = [
      { a: valentina, r: [true, true, true, true] },
      { a: tomas, r: [true, false, true] },
      { a: camila, r: [true, true] },
      { a: joaquin, r: [true] },
    ]
    await Promise.all(
      avance.map(async ({ a, r }) => {
        await empezarTarea(a.pagina, 0)
        await resolver(a.pagina, r)
      }),
    )
    await anotarPistas(sql, valentina.userId, tarea2, [PREGUNTAS[3].id])
    await anotarPistas(sql, tomas.userId, tarea2, [PREGUNTAS[1].id])
    log('alumnos rindiendo la tarea 2')
    await pv.goto(`${BASE}/teacher/grupos/${grupoId}?pestaña=tareas`)
    const rindiendo = pv.getByRole('button', { name: /rindiendo ahora/ })
    await esperar(rindiendo, 60_000)
    t('rindiendo')
    await pausa(1300)
    await rindiendo.first().click()
    const enVivo = pv.locator('[data-en-vivo]')
    await esperar(enVivo, 30_000)
    await pausa(1200)
    await enVivo.scrollIntoViewIfNeeded()
    await pausa(3200)
    t('fin')
    // La captura, desde otra pestaña más alta (sin video) con el seguimiento ya abierto.
    const alta = await ctx.newPage()
    await alta.setViewportSize({ width: 1280, height: 1000 })
    await alta.goto(`${BASE}/teacher/grupos/${grupoId}?pestaña=tareas`)
    const r2 = alta.getByRole('button', { name: /rindiendo ahora/ })
    await esperar(r2, 60_000)
    await r2.first().click()
    const ev2 = alta.locator('[data-en-vivo]')
    await esperar(ev2, 30_000)
    await alta.waitForTimeout(1200)
    await ev2.evaluate((el) => {
      const y = el.getBoundingClientRect().top + window.scrollY - 78
      window.scrollTo(0, y)
    })
    await alta.waitForTimeout(600)
    await webp(alta, path.join(SALIDA, 'en-vivo.webp'))
    await alta.close()
    videoCrudo = await pv.video().path()
    await ctxV.close()
    log('marcas del reel', marcas)
    await finalizar(marcas, videoCrudo)
  } finally {
    for (const c of contextosDeAlumnos) await c.close().catch(() => {})
    await navegador.close().catch(() => {})
    await borrar(sql, [DOCENTE_ID])
    const quedan = await restos(sql)
    if (quedan.length) await borrar(sql, quedan)
    const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM users WHERE id LIKE ${PREFIJO_ID + '%'} OR email LIKE ${'%' + PREFIJO_ID + '%'}`
    const [{ m }] = await sql`SELECT COUNT(*)::int AS m FROM teacher_programs WHERE user_id LIKE ${PREFIJO_ID + '%'}`
    console.log(`LIMPIEZA: usuarios restantes ${n}, materias restantes ${m}`)
  }
}

/** hoy-completa.png -> para-hoy.webp (recorte); el video crudo -> reel.mp4. */
async function finalizar(marcas, videoCrudo) {
  const completa = path.join(TMP, 'hoy-completa.png')
  const meta = await sharp(completa).metadata()
  log('Hoy completa', meta.width, meta.height)
  const alto = Math.min(meta.height, Number(process.env.AU1_ALTO_HOY ?? 1100))
  await sharp(completa).extract({ left: 0, top: 0, width: meta.width, height: alto }).resize({ width: 1280 }).webp({ quality: 80, effort: 6 }).toFile(path.join(SALIDA, 'para-hoy.webp'))
  await variantes(path.join(SALIDA, 'para-hoy.webp'))
  log('para-hoy.webp', (statSync(path.join(SALIDA, 'para-hoy.webp')).size / 1024).toFixed(0), 'KB')

  const mp4 = path.join(SALIDA, 'reel.mp4')
  // Dos tramos con un corte (se quita la espera de que los alumnos respondan): de «ya se ve la materia» a «la tarea está
  // en el grupo», y del seguimiento en vivo hasta el final. El video empieza un poco antes de `tv0` (offset).
  const off = Number(process.env.AU1_OFFSET ?? 0)
  const tramos = [
    [marcas.inicio - 0.4 + off, marcas.mandada + 1.3 + off],
    [marcas.rindiendo - 0.3 + off, marcas.fin + off],
  ]
  const filtros = tramos.map(([a, b], i) => `[0:v]trim=start=${a.toFixed(2)}:end=${b.toFixed(2)},setpts=PTS-STARTPTS,fps=24,scale=1280:720[v${i}]`).join(';')
  const grafico = `${filtros};[v0][v1]concat=n=2:v=1:a=0[v]`
  const r = spawnSync('ffmpeg', ['-y', '-i', videoCrudo, '-an', '-filter_complex', grafico, '-map', '[v]', '-c:v', 'libx264', '-profile:v', 'main', '-pix_fmt', 'yuv420p', '-crf', process.env.AU1_CRF ?? '26', '-preset', 'slow', '-movflags', '+faststart', mp4], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`ffmpeg: ${r.stderr.slice(-500)}`)
  const dur = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4], { encoding: 'utf8' }).stdout.trim()
  log('reel.mp4', (statSync(mp4).size / 1024 / 1024).toFixed(2), 'MB,', dur, 's')
  const p = spawnSync('ffmpeg', ['-y', '-ss', process.env.AU1_POSTER ?? String(Math.max(0, marcas.revision - (marcas.inicio - 0.4) + 1.5).toFixed(2)), '-i', mp4, '-frames:v', '1', path.join(TMP, 'poster.png')], { encoding: 'utf8' })
  if (p.status !== 0) throw new Error(`ffmpeg poster: ${p.stderr.slice(-500)}`)
  await sharp(path.join(TMP, 'poster.png')).webp({ quality: 80, effort: 6 }).toFile(path.join(SALIDA, 'reel-poster.webp'))
  log('reel-poster.webp', (statSync(path.join(SALIDA, 'reel-poster.webp')).size / 1024).toFixed(0), 'KB')
}

main().catch((e) => {
  console.error('FALLÓ:', e)
  process.exitCode = 1
})
