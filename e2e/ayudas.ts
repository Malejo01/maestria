import { expect, type Locator, type Page, type ConsoleMessage } from '@playwright/test'

/**
 * Ayudas de las pruebas de punta a punta (O1). Usuarios de staging:
 *   - Irina Álvarez (`stg-user-0008`): docente con materias y grupos.
 *   - Sofía Ramírez (`stg-demo-sofia`): alumna con cuenta, en el grupo Lengua de Irina.
 */
export const DOCENTE = 'Irina'
export const ALUMNA = 'Sofía'
/** Los ids del seed de staging de los usuarios que los specs nombran. */
const IDS_DEL_SEED: Record<string, string> = { [ALUMNA]: 'stg-demo-sofia' }
/** Grupo Lengua de Irina (id 2), con la tarea "Prueba M1 · sin conexión". */
export const GRUPO_LENGUA = { id: 2, codigo: 'ADVU7B' }

/**
 * CU4 · El contenido de la pantalla, sin la copia oculta del streaming. React 19 manda cada límite de Suspense resuelto en un
 * `<div hidden id="S:n">` al final del `body`, fuera de `#contenido`, y lo saca al revelarlo; mientras tanto, un marcador de
 * pantalla buscado a nivel de página (`page.locator('[data-comparten]')`) puede contar la copia oculta y la visible, y falla
 * con `strict mode violation`. Buscarlo dentro de `#contenido` cuenta solo la visible. Lo exige tests/copia-oculta-en-e2e.test.ts.
 * Medición: docs/calidad/copia-oculta-cu4-2026-12-21.md.
 */
export function contenido(page: Page): Locator {
  return page.locator('#contenido')
}

/** Entra por el ingreso de desarrollo como el usuario cuyo nombre contiene `nombre`. */
export async function entrarComo(page: Page, nombre: string) {
  // /sign-in/dev lista sólo doce usuarios: los docentes sembrados por las corridas desplazan a los del seed.
  // Con un id conocido se entra directo, sin depender de la lista.
  const id = IDS_DEL_SEED[nombre]
  if (id) {
    await entrarConId(page, id)
    await page.goto('/')
    return
  }
  await page.goto('/sign-in/dev')
  const boton = page.getByRole('button', { name: new RegExp(nombre) }).first()
  await expect(boton, 'El ingreso de desarrollo sólo existe con `npm run dev:staging`').toBeVisible()
  await boton.click()
  await page.waitForURL((url) => !url.pathname.startsWith('/sign-in'), { timeout: 60_000 })
}

/** Un sufijo para que los datos de cada corrida no choquen: "E2E · 22/11 03:15:07". */
export function marca(): string {
  const ahora = new Date()
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${dos(ahora.getDate())}/${dos(ahora.getMonth() + 1)} ${dos(ahora.getHours())}:${dos(ahora.getMinutes())}:${dos(ahora.getSeconds())}`
}

/** BP1 · `BP_IA_REAL=1`: los specs que simulan la generación la dejan pasar a la IA real (Haiku genera, Sonnet verifica). */
export const IA_REAL = process.env.BP_IA_REAL === '1'

/**
 * La IA simulada: `/api/generate-quiz` devuelve preguntas fijas, tantas como
 * se pidieron (el cliente descarta una tanda incompleta). Correr las pruebas no gasta.
 */
export async function simularGeneracion(page: Page, opciones: { diagnostico?: { userId: string; programId?: number } } = {}) {
  // BP1: con BP_IA_REAL=1 la generación va a la IA de verdad (cuesta: ver docs/tandas/tanda-bp-2026-12-10.md).
  if (IA_REAL) return
  await page.route('**/api/generate-quiz', async (ruta) => {
    const pedido = ruta.request().postDataJSON() as { questionCount?: number; autodidactaTipo?: string; teacherProgramId?: number } | null
    // CS2: el diagnóstico de «Me preparo solo» trae el cobro firmado, como la generación real (CQ1).
    const cobro = await cobroDelPedido(pedido, opciones.diagnostico)
    await ruta.fulfill({ json: { questions: preguntasSimuladas(Number(pedido?.questionCount) || 3), ...(cobro ? { cobro } : {}) } })
  })
}

/**
 * CS2 (C146): el `cobro` que la generación real le pone a un diagnóstico, para el cuerpo simulado. Solo si el pedido es un
 * diagnóstico de la alumna indicada; la materia sale del pedido (`teacherProgramId`) salvo que se la dé. Devuelve solo el cobro.
 */
export async function cobroDelPedido(
  pedido: { autodidactaTipo?: string; teacherProgramId?: number } | null,
  diagnostico?: { userId: string; programId?: number },
) {
  if (!diagnostico || pedido?.autodidactaTipo !== 'diagnostico') return null
  const programId = diagnostico.programId ?? Number(pedido.teacherProgramId)
  if (!Number.isInteger(programId) || programId <= 0) throw new Error('El pedido del diagnóstico no trae la materia (teacherProgramId)')
  return cobroFirmado(diagnostico.userId, programId)
}

/** Los modos de práctica del diálogo de generar (radio «Enfoque de la tarea»). */
export const MODO_PRACTICO = /^(Ejercicios|Examen práctico|Práctico:)/

/**
 * AM4: en el diálogo de generar se elige el modo (radio) y la cantidad, y recién
 * el botón «Generar N preguntas …» genera. Con el diálogo abierto (después de
 * «Generar la tarea»), deja al docente en «Revisá y aprobá» (AM5).
 */
export async function elegirYGenerar(page: Page, cantidad: number, modo: RegExp = MODO_PRACTICO) {
  await page.getByRole('radio', { name: modo }).first().click()
  await page.getByRole('spinbutton', { name: 'Cantidad de preguntas' }).fill(String(cantidad))
  await page.getByRole('button', { name: /^Generar \d+ preguntas?/ }).click()
}

/**
 * AM5: con la revisión abierta, «Listo: guardar» y la acción de después
 * (AS5: «Mandar la tarea» o «Probarlo yo»).
 */
export async function guardarYSeguir(page: Page, despues: 'Mandar la tarea' | 'Probarlo yo') {
  await expect(page.getByRole('heading', { name: /^Revisá y aprobá/ })).toBeVisible({ timeout: 120_000 })
  const guardar = page.getByRole('button', { name: 'Listo: guardar' })
  await expect(guardar).toBeEnabled({ timeout: 120_000 })
  await guardar.click()
  await page.getByRole('button', { name: despues, exact: true }).click({ timeout: 60_000 })
}

const creadosPorPagina = new WeakMap<Page, number[]>()

/**
 * AM5: generar crea un borrador (y «Listo: guardar» lo deja listo) en la cuenta del docente.
 * Con esto el spec anota los ids que se crean; `borrarCuestionarios` (en un `afterEach`) los borra.
 */
export function vigilarCuestionarios(page: Page) {
  const ids: number[] = []
  creadosPorPagina.set(page, ids)
  page.on('response', async (respuesta) => {
    if (respuesta.url().endsWith('/api/teacher/quizzes') && respuesta.request().method() === 'POST') {
      const cuerpo = (await respuesta.json().catch(() => null)) as { quiz?: { id?: number } } | null
      if (cuerpo?.quiz?.id) ids.push(cuerpo.quiz.id)
    }
  })
}

export async function borrarCuestionarios(page: Page) {
  for (const id of creadosPorPagina.get(page) ?? []) await page.request.delete(`/api/teacher/quizzes/${id}`).catch(() => {})
}

/** Las preguntas que devuelve la IA simulada. */
export function preguntasSimuladas(cantidad = 3) {
  return Array.from({ length: cantidad }, (_, i) => ({
    id: `e2e-${i + 1}`,
    type: 'multiple_choice',
    topic: 'e2e',
    topicName: 'Tema de prueba',
    question: `Pregunta de prueba ${i + 1}: ¿cuánto es ${i + 2} + ${i + 2}?`,
    options: [String((i + 2) * 2), String((i + 2) * 2 + 1), String((i + 2) * 2 + 2), String((i + 2) * 2 + 3)],
    correctAnswer: 0,
    explanation: `${i + 2} + ${i + 2} = ${(i + 2) * 2}.`,
  }))
}

/**
 * Responde la pregunta que está en pantalla, sin importar si está bien: elige
 * la primera opción o escribe "1", toca Verificar y después Siguiente.
 */
export async function responderUna(page: Page) {
  // LS193b · Si la pregunta ya está verificada (la llamada anterior no llegó a tocar «Siguiente» / «Ver resultados» con el servidor lento), se sigue desde ahí.
  const yaVerificada = page.getByRole('button', { name: /^(Siguiente|Ver resultados)$/ })
  if (await yaVerificada.isVisible().catch(() => false)) {
    await yaVerificada.click()
    return
  }
  const opciones = page.getByRole('radio')
  const campo = page.locator('input[inputmode="decimal"], input[inputmode="text"], textarea').first()
  // Se espera a que la pregunta dibuje sus opciones o su campo (un isVisible instantáneo perdía la carrera al cambiar de pregunta).
  await opciones.first().or(campo).first().waitFor({ state: 'visible', timeout: 20_000 })
  if (await opciones.first().isVisible().catch(() => false)) {
    await opciones.first().click()
  } else {
    await campo.fill('1')
  }
  await page.getByRole('button', { name: /^(Verificar|Siguiente|Terminar)/ }).first().click()
  // Se espera el botón que sigue (un isVisible instantáneo perdía la carrera, sobre todo en la última pregunta).
  const siguiente = page.getByRole('button', { name: /^(Siguiente|Ver resultados)$/ })
  if (await siguiente.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false)) await siguiente.click()
}

/**
 * Diagnóstico o simulacro (devolución al final, sin «Verificar»): elige la primera opción y toca «Siguiente»
 * («Terminar» en la última). LS207b · El motor remonta toda la pregunta al cambiar de número (`key` en
 * components/quiz-engine.tsx), así que después de «Siguiente» se espera a que la pregunta vieja se desmonte: sin eso, el
 * radio de la vuelta siguiente podía caer sobre la pregunta que se iba y el botón de avanzar quedaba esperando 20 s.
 */
export async function responderAlFinalUna(page: Page, ultima: boolean) {
  const primero = page.getByRole('radio').first()
  await primero.click()
  const viejo = await primero.elementHandle()
  await page.getByRole('button', { name: ultima ? 'Terminar' : 'Siguiente', exact: true }).click()
  if (!ultima && viejo) await page.waitForFunction((el) => !el.isConnected, viejo, { timeout: 20_000 })
}

/**
 * Entra por el ingreso de desarrollo con el id del usuario, sin pasar por la
 * lista de /sign-in/dev (que muestra sólo doce): para un usuario recién
 * creado en staging (O13).
 */
export async function entrarConId(page: Page, userId: string) {
  // L65: contra un build no hay ingreso de desarrollo. Con E2E_INGRESO (un `npm run dev:staging` aparte, mismo AUTH_SECRET) se
  // entra ahí; la cookie de `localhost` no distingue puertos y el build la acepta. Sin la variable, como siempre.
  const ingreso = process.env.E2E_INGRESO?.replace(/\/+$/, '') ?? ''
  const { csrfToken } = (await (await page.request.get(`${ingreso}/api/auth/csrf`)).json()) as { csrfToken: string }
  const res = await page.request.post(`${ingreso}/api/auth/callback/dev`, { form: { csrfToken, userId, callbackUrl: '/' } })
  expect(res.ok(), 'el ingreso de desarrollo sólo existe con `npm run dev:staging`').toBe(true)
}

/**
 * Ronda T · E2: la base de STAGING para un e2e que necesita dejarla en un
 * estado (por ejemplo, lo que contó el servidor cuando la IA está simulada en
 * el navegador). Se niega si la base no está marcada staging.
 */
export async function sqlDeStaging() {
  const { readFileSync, existsSync } = await import('node:fs')
  const { neon } = await import('@neondatabase/serverless')
  // En un worktree (.claude/worktrees/<n>) no hay .env*: se lee el de la carpeta principal, sin copiarlo.
  const archivo = ['.env.staging.local', '../../../.env.staging.local'].find((a) => existsSync(a)) ?? '.env.staging.local'
  const url = readFileSync(archivo, 'utf8').match(/^DATABASE_URL=(.*)$/m)?.[1]?.replace(/^["']|["']$/g, '')
  if (!url) throw new Error('Falta DATABASE_URL en .env.staging.local')
  const sql = neon(url)
  const [env] = (await sql`SELECT environment FROM deployment_env LIMIT 1`) as { environment: string }[]
  if (env?.environment !== 'staging') throw new Error('Sólo contra una base marcada staging')
  return sql
}

/**
 * Ronda X: capturas a 360, 390 y 1280 px, en claro y oscuro, sin recargar
 * (el modo oscuro es `data-theme="oscuro"` en <html>, lib/tema.ts). Sirve para
 * una pantalla con estado que se perdería al recargar.
 */
export async function capturarSinRecargar(page: Page, carpeta: string, nombre: string, enfocar?: Locator) {
  for (const modo of ['claro', 'oscuro'] as const) {
    await page.evaluate((m) => {
      if (m === 'oscuro') document.documentElement.dataset.theme = 'oscuro'
      else delete document.documentElement.dataset.theme
    }, modo)
    for (const ancho of [360, 390, 1280]) {
      await page.setViewportSize({ width: ancho, height: 800 })
      await page.waitForTimeout(250) // pausa de captura: el reacomodo al ancho
      if (enfocar) await enfocar.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await page.screenshot({ path: `${carpeta}/${nombre}-${ancho}-${modo}.png` })
    }
  }
  await page.evaluate(() => delete document.documentElement.dataset.theme)
  await page.setViewportSize({ width: 1280, height: 800 })
}

/**
 * LS218 · Captura de página completa sin la barra inferior del celular en el medio.
 *
 * En el celular la barra inferior de la app es `position: fixed`: en una captura `fullPage: true` Playwright agranda el
 * viewport para toda la altura y la barra queda pintada a la altura del viewport original, tapando contenido (en la
 * materia abierta tapaba «Sí / No / Dejarlo así»). Es un defecto de la captura, no de la app. Acá la barra pasa a
 * `static` SOLO durante la captura (queda al final del documento, donde corresponde) y se deshace enseguida.
 * Con `ancho` de escritorio la barra no existe (`md:hidden`) y no cambia nada.
 */
export async function capturaCompleta(page: Page, ruta: string) {
  const estilo = await page.addStyleTag({ content: 'nav[data-barra-inferior] { position: static !important; }' })
  try {
    return await page.screenshot({ path: ruta, fullPage: true })
  } finally {
    await estilo.evaluate((el) => (el as Element).remove())
  }
}

/**
 * AN3: en el inicio del docente «Tus primeros pasos» llega plegada (un botón con el conteo, «aria-expanded»).
 * Los pasos —y «Probar con una materia de ejemplo»— están adentro: se despliega si hace falta. Si la lista
 * ya no corresponde (los cinco hechos) no hay botón y no hace nada.
 */
export async function desplegarPrimerosPasos(page: Page) {
  const boton = page.getByRole('button', { name: /Tus primeros pasos/ })
  try {
    await boton.waitFor({ state: 'visible', timeout: 20_000 })
  } catch {
    return
  }
  if ((await boton.getAttribute('aria-expanded')) === 'false') await boton.click()
}

/**
 * CT4 · Espera a que `locator` se vea, hasta `ms`, y dice si apareció. Para las ramas opcionales: `isVisible` con la opción `timeout`
 * ignora el `timeout` (Playwright 1.63) y contesta ya, sin esperar; `waitFor` sí espera. Nunca falla.
 */
export async function aparece(locator: Locator, ms: number): Promise<boolean> {
  return locator.waitFor({ state: 'visible', timeout: ms }).then(
    () => true,
    () => false,
  )
}

/**
 * AS4 · En el paso del temario de «Crear materia», contesta «¿Tenés tu programa en un archivo?».
 * Si el asistente ya se abrió con un camino elegido (subir el programa, plan oficial), la pregunta no
 * aparece y no se hace nada: sirve para los dos modos de abrirlo.
 */
export async function contestarPreguntaDelArchivo(dialogo: Locator, respuesta: 'archivo' | 'plan') {
  const boton = dialogo.getByRole('button', { name: respuesta === 'archivo' ? /^Sí, subirlo/ : 'No, elegir del plan oficial' })
  if (await aparece(boton, 3_000)) await boton.click()
}

/**
 * Después del alta con el rol guardado en localStorage (la entrada de un docente nuevo, desde la portada):
 * la bienvenida elige sola, guarda rol y modalidad y el panel se ve, pero contra Next 16.5 el JWT de la cookie
 * queda con `role: null` e `isOnboarded: false` (el `update()` de la sesión no lo refresca en ese camino).
 * Entonces el primer `page.goto` completo vuelve a mostrar «¿Cómo entrás?» (AC8, AF7, AK4, AE5: ver el informe
 * de AU4). Acá se espera unos segundos a que la sesión se ponga al día; si no, se hace lo que haría un docente
 * con la pantalla delante: elegir otra vez «Soy docente» (y cómo da clases) para que el JWT se refresque por
 * el camino del clic, que sí anda.
 */
export async function esperarAltaCompleta(page: Page, modalidad: 'curso' | 'particular' = 'curso') {
  const alta = async () => ((await (await page.request.get('/api/auth/session')).json()) as { user?: { isOnboarded?: boolean } })?.user?.isOnboarded === true
  for (let i = 0; i < 4; i++) {
    if (await alta()) return
    await page.waitForTimeout(1500) // intervalo de reintento del sondeo de la sesión (4 veces), no una espera suelta
  }
  await page.goto('/')
  const soyDocente = page.getByRole('button', { name: /Soy docente/ })
  if (await aparece(soyDocente, 15_000)) await soyDocente.click()
  const como = page.getByText(modalidad === 'curso' ? 'Doy clases en un curso' : 'Doy clases particulares', { exact: true })
  if (await aparece(como, 8_000)) await como.click()
  await expect
    .poll(alta, { timeout: 30_000, message: 'la sesión no quedó «dado de alta» (isOnboarded) después de elegir el rol' })
    .toBe(true)
}

/**
 * CS2 (C146) · El cobro firmado del diagnóstico, igual que lo firma el servidor (CQ1), para ponerlo en la respuesta simulada de
 * la generación. Lee AUTH_SECRET de `.env.staging.local` (el de :3100, ver scripts/dev-staging.mjs) y, como `sqlDeStaging`, se
 * niega si la base no está marcada staging. El secreto no se imprime ni se guarda: sale solo `{ emitidoEn, firma }`.
 */
export async function cobroFirmado(userId: string, programId: number, emitidoEn?: number) {
  await sqlDeStaging() // se niega si la base no es staging
  const { readFileSync, existsSync } = await import('node:fs')
  const archivo = ['.env.staging.local', '../../../.env.staging.local'].find((a) => existsSync(a)) ?? '.env.staging.local'
  const { firmarCobroConSecreto, secretoDeStaging } = await import('./cobro-firmado')
  return firmarCobroConSecreto(secretoDeStaging(readFileSync(archivo, 'utf8')), userId, programId, emitidoEn)
}

/**
 * CP5 · CQ2 (D4): la cuenta `stg-demo-sofia` ya tiene más de 5 materias (las corridas viejas las fueron dejando) y el servidor no la deja
 * crear otra ni dibuja el formulario de materia nueva. Los specs que CREAN una materia entran con una alumna nueva por corrida
 * (como cq1/cq2) y la borran al final con `borrarAlumnaNueva`. Datos «@staging.invalid».
 */
export async function alumnaNueva(page: Page, etiqueta: string): Promise<string> {
  const sql = await sqlDeStaging()
  const { sinPrimeraVez } = await import('./ar1-ayudas')
  await sinPrimeraVez(page.context())
  const id = `stg-cp5-${etiqueta}-${Date.now().toString(36)}`
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${id}, ${`${id}@staging.invalid`}, 'Alumna Prueba CP5', 'ALUMNO', true, NOW(), NOW())
  `
  await entrarConId(page, id)
  await page.goto('/')
  return id
}

export async function borrarAlumnaNueva(id: string | null) {
  if (!id) return
  const sql = await sqlDeStaging()
  await sql`DELETE FROM autodidacta_resultados WHERE user_id = ${id}`.catch(() => {})
  await sql`DELETE FROM autodidacta_usos WHERE user_id = ${id}`.catch(() => {})
  await sql`DELETE FROM teacher_programs WHERE user_id = ${id}`.catch(() => {})
  await sql`DELETE FROM users WHERE id = ${id}`.catch(() => {})
}

/**
 * CP5 · «Práctica de hoy»: con una práctica o un simulacro ya hecho hoy, el plan dice «Listo por hoy» y no ofrece el botón
 * (`practicoHoy`, lib/autodidacta.ts). Los specs que eligen «la última materia de Sofía» heredan lo que hizo otra corrida el mismo día:
 * se borran de esa materia los resultados de práctica y simulacro de hoy (día argentino) para que el botón vuelva. Solo si la
 * materia es de un usuario `stg-` y solo los de su dueño: nunca alcanza a una invitada (su id lo genera la app) ni a otra persona.
 */
export async function reabrirLaPracticaDeHoy(materiaId: number) {
  const sql = await sqlDeStaging()
  await sql`
    DELETE FROM autodidacta_resultados r
    USING teacher_programs t
    WHERE r.program_id = ${materiaId} AND t.id = r.program_id AND r.user_id = t.user_id AND t.user_id LIKE 'stg-%'
      AND r.tipo IN ('practica', 'simulacro')
      AND (r.creado_el AT TIME ZONE 'America/Argentina/Buenos_Aires')::date = (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
  `
}

/**
 * L30 (C460) · Con resultados, «Elegí qué practicar» llega plegado si la pantalla tiene otra acción del día: lo abre si hace
 * falta (el gesto de cq3). Espera a que el plegado exista, así no se saltea por preguntar antes de que cargue la materia.
 */
export async function abrirElPracticar(page: Page) {
  const plegado = contenido(page).locator('[data-practicar-plegado]')
  await expect(plegado).toBeAttached({ timeout: 60_000 })
  if ((await plegado.getAttribute('open')) === null) await plegado.locator('summary').first().click()
  await expect(plegado).toHaveAttribute('open', '')
}

/** L18-a · «Ajustes y calendario» (nombre, temas y calendario) llega plegado: lo abre si hace falta. */
export async function abrirAjustes(page: Page) {
  const plegado = contenido(page).locator('[data-ajustes-de-la-materia]')
  await expect(plegado).toBeVisible({ timeout: 60_000 })
  if ((await plegado.getAttribute('open')) === null) await plegado.locator('summary').first().click()
  await expect(plegado).toHaveAttribute('open', '')
}

/**
 * `/_vercel/insights` (y speed-insights) solo existen en Vercel: en un build servido en local dan 404 y ensucian la consola. No son un
 * error del producto, así que los recorridos que exigen la consola limpia no los cuentan.
 */
export function esDeVercel(m: ConsoleMessage): boolean {
  return `${m.text()} ${m.location().url}`.includes('/_vercel/')
}
