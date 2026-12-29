import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { contenido, sqlDeStaging } from './ayudas'
import { BASE, esperarHidratacion, HAY_STAGING, MOTIVO_SIN_STAGING } from './az-ayudas'
import { llegarA } from './portal-ayudas'
import { RESULTADOS } from '@/lib/textos'
import {
  ENDPOINTS_DE_GENERACION, entornoDeLaMedicion, ES_MODELO_DE_GOOGLE, esFase, exigirSinGoogle, exigirVariablesDeAnthropic, invitadosDeLaFase, NOMBRE_DE_LA_FASE_EN_EL_INVITADO,
  materiasPedidas, origenDeLaSesion, PREGUNTAS_POR_PRACTICA, saldoDeLaFase, sesionesDe, siguienteNDeLosNombres, temasFlojos, TOPES_USD, FASES,
  type Fase, type RegistroDeSesion, type Sesion, type Slug,
} from '../scripts/qa/com2h-medicion'

/**
 * COM2h · Medición del costo por alumno gratis, ANTES y DESPUÉS del banco. IA REAL (Haiku para generar, Sonnet para verificar; Gemini 0).
 * Lo corre el lead; este spec se saltea solo sin `COM2H_FASE`, así la regresión sin IA no gasta. (Va en `EXCLUIDOS` de regresion-sin-ia.mjs.)
 *
 * La regla se escribió antes de medir (docs/tandas/tanda-com-2026-12-22-plan.md, «COM2h») y no se cambia después de ver los números.
 *
 * Servidor: `bash scripts/qa/dev-staging-claude.sh` en :3000, con MAESTRIA_PORTAL_INSTITUCION=1 (y MAESTRIA_BANCO_DEL_PROGRAMA=1 SOLO en
 * «despues» e «intenso»; SIN ella en «antes»). Antes de correr: el seed del instituto (`seed-staging-instituto-demo.ts --env=staging`) y, para
 * «despues», la 080 y el banco armado (`armar-banco-del-programa.ts --real --max-usd=2.5`).
 *
 *   COM2H_FASE=antes    E2E_BASE=http://localhost:3000 npx playwright test e2e/com2h-medir-costo.spec.ts --workers=1 --retries=0
 *   COM2H_FASE=despues  E2E_BASE=http://localhost:3000 npx playwright test e2e/com2h-medir-costo.spec.ts --workers=1 --retries=0
 *   COM2H_FASE=intenso  E2E_BASE=http://localhost:3000 npx playwright test e2e/com2h-medir-costo.spec.ts --workers=1 --retries=0
 *
 * Qué hace cada invitado (`stg-com2h-<fase>-<n>`, entra por la interfaz del portal), por materia: 1 diagnóstico y 4 prácticas de 10 preguntas
 * (unidad 1, unidad 2, unidad 3 y «lo flojo»: los 3 temas con menos aciertos de su diagnóstico). Responde siempre la primera opción.
 * El «intenso» hace 3 prácticas de 10 de UN solo tema (el primero de la unidad 1 de Análisis), para forzar al menos una reposición.
 *
 * `COM2H_MATERIAS=democssoc` (slugs separados por coma) limita las materias de la fase: sirve para completar lo que falta sin repetir lo medido.
 * El tope se sigue leyendo sobre TODOS los `stg-com2h-<fase>-*` (también los de corridas anteriores) y el `<n>` del invitado sigue al último que exista.
 *
 * Antes de cada pedido y de cada respuesta frena si lo ya gastado en la fase (suma de `ai_usage_log` por `user_id`) pasó su tope:
 * antes 0,6 · después 0,4 (con el intenso adentro). Al terminar cada sesión escribe un JSON en COM2H_SALIDA (por defecto, la carpeta
 * `com2h` del scratchpad). NO borra a los invitados: `ai_usage_log` se va en cascada con el usuario. La limpieza es otro paso:
 * `npx tsx scripts/qa/com2h-limpiar.ts --env=staging --borrar`, después del resumen (`com2h-resumen.ts`).
 */
const FASE = process.env.COM2H_FASE
const SALIDA = process.env.COM2H_SALIDA ?? 'C:\\Users\\lizar\\AppData\\Local\\Temp\\claude\\s\\033341568393\\scratchpad\\com2h'
const SLUG_DEL_INSTITUTO = 'instituto-demo'
const HAY_FASE = esFase(FASE)
const MATERIAS_PEDIDAS = HAY_FASE ? materiasPedidas(process.env.COM2H_MATERIAS) : null

test.skip(!HAY_STAGING, MOTIVO_SIN_STAGING)
test.skip(!HAY_FASE, `Sin COM2H_FASE=${FASES.join('|')}: es la medición con IA real y no corre sola`)
test.describe.configure({ mode: 'serial' })

type Sql = Awaited<ReturnType<typeof sqlDeStaging>>
let sql: Sql | undefined
let contexto: BrowserContext
let page: Page
let navegador: Browser

/** Un navegador limpio por invitado: sin la cookie del anterior, el portal vuelve a pedir el nombre. */
async function contextoNuevo() {
  await contexto?.close()
  contexto = await navegador.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', reducedMotion: 'reduce' })
  page = await contexto.newPage()
  // Defensa: lo que no es parte de la medición (leer un programa, el trabajo práctico) se ataja y no gasta.
  await page.route(/\/api\/(autodidacta\/[^/]+\/trabajo-practico|curriculum\/parse-program)/, (ruta) => ruta.abort('blockedbyclient'))
}
/** Aviso de los defectos que no tiran la medición (se escriben en el JSON de la sesión). */
let notasDeLaSesion: string[] = []
/** Una vez pasado el tope (o visto un modelo de Google) no corre nada más de la fase. */
let cortado = false

/** Los usuarios de las fases que comparten el tope con la fase pedida (por nombre: son los invitados `stg-com2h-<fase>-…`). */
async function gastadoPorFase(): Promise<Partial<Record<Fase, number>>> {
  const salida: Partial<Record<Fase, number>> = {}
  for (const f of FASES) {
    const [r] = (await sql!`
      SELECT COALESCE(SUM(a.estimated_cost_usd), 0)::float8 AS usd
      FROM ai_usage_log a JOIN users u ON u.id = a.user_id
      WHERE u.is_guest = TRUE AND u.name LIKE ${`stg-com2h-${f}-%`}
    `) as { usd: number }[]
    salida[f] = Number(r.usd)
  }
  return salida
}

/** Frena ANTES de pedir si lo gastado en la fase ya pasó su tope. */
async function exigirSaldo(fase: Fase, cuando: string) {
  const s = saldoDeLaFase(fase, await gastadoPorFase())
  if (!s.ok) cortado = true
  if (!s.ok) throw new Error(`Tope de la fase «${fase}» alcanzado ${cuando}: gastado USD ${s.gastado.toFixed(4)} de ${s.tope}. Se corta acá y no se toma de otra parte.`)
}

async function usdDe(userId: string): Promise<{ usd: number; filas: number; generacion: number; google: number }> {
  const [r] = (await sql!`
    SELECT COALESCE(SUM(estimated_cost_usd), 0)::float8 AS usd, COUNT(*)::int AS filas,
           COUNT(*) FILTER (WHERE endpoint = ANY(${ENDPOINTS_DE_GENERACION as string[]}))::int AS generacion,
           COUNT(*) FILTER (WHERE model ~* 'gemini|google')::int AS google
    FROM ai_usage_log WHERE user_id = ${userId}
  `) as { usd: number; filas: number; generacion: number; google: number }[]
  return { usd: Number(r.usd), filas: Number(r.filas), generacion: Number(r.generacion), google: Number(r.google) }
}

/** Sin la 080 no hay banco: la tabla no existe y se cuenta 0. */
async function servidasDe(userId: string): Promise<number> {
  const filas = (await sql!`SELECT COUNT(*)::int AS n FROM banco_programa_servidas WHERE user_id = ${userId}`.catch(() => [{ n: 0 }])) as { n: number }[]
  return Number(filas[0].n)
}

async function stockDelPrograma(slug: Slug): Promise<number | null> {
  const filas = (await sql!`
    SELECT COUNT(*)::int AS n FROM banco_programa_preguntas p JOIN programas_compartidos pc ON pc.id = p.programa_id AND pc.slug = ${slug} WHERE p.estado = 'activa'
  `.catch(() => null)) as { n: number }[] | null
  return filas ? Number(filas[0].n) : null
}

/** Espera a que las filas tardías (corrección, pista) terminen de entrar: el total tiene que repetirse dos lecturas seguidas. */
async function esperarQueSeAsiente(userId: string) {
  let previo = ''
  await expect
    .poll(
      async () => {
        const { usd, filas } = await usdDe(userId)
        const actual = `${usd}/${filas}`
        const igual = actual === previo
        previo = actual
        return igual
      },
      { intervals: [1_500], timeout: 25_000 },
    )
    .toBe(true)
    .catch(() => undefined)
}

function escribir(r: RegistroDeSesion) {
  mkdirSync(SALIDA, { recursive: true })
  writeFileSync(join(SALIDA, `${r.fase}-${r.user_id}-${r.slug}-${r.sesion}.json`), JSON.stringify(r, null, 2))
}

/** El siguiente `<n>` sigue al último invitado de esta fase que exista (por nombre): no pisa a los de una corrida anterior, aunque falten números. */
async function siguienteN(fase: Fase): Promise<number> {
  const filas = (await sql!`SELECT name FROM users WHERE is_guest = TRUE AND name LIKE ${`stg-com2h-${fase}-%`}`) as { name: string }[]
  return siguienteNDeLosNombres(fase, filas.map((x) => x.name))
}

/** Lo que se va sabiendo de la sesión en curso: si el error salta a mitad, no se pierde. */
const progreso: { ttfqMs: number | null; respondidas: number; pedidas: number } = { ttfqMs: null, respondidas: 0, pedidas: 0 }

/** Hecha la sesión: usd de la sesión, tiempo hasta la primera pregunta, de dónde salió, y el JSON. Aunque falle, se escribe. */
async function medirSesion(
  m: { fase: Fase; slug: Slug; materia: string; sesion: Sesion; userId: string; nombre: string },
  correr: () => Promise<{ ttfqMs: number | null; respondidas: number }>,
) {
  notasDeLaSesion = []
  progreso.ttfqMs = null
  progreso.respondidas = 0
  progreso.pedidas = 0
  await exigirSaldo(m.fase, `antes de la sesión «${m.sesion}»`)
  const antes = await usdDe(m.userId)
  const servidasAntes = await servidasDe(m.userId)
  const stock = await stockDelPrograma(m.slug)
  const empezo = new Date().toISOString()
  let ttfqMs: number | null = null
  let respondidas = 0
  let error: string | undefined
  try {
    const hecho = await correr()
    ttfqMs = hecho.ttfqMs
    respondidas = hecho.respondidas
  } catch (e) {
    error = e instanceof Error ? e.message.split('\n')[0] : String(e)
  }
  // Lo anotado a medida que se supo (si el error saltó a mitad) no se pierde.
  ttfqMs = ttfqMs ?? progreso.ttfqMs
  respondidas = Math.max(respondidas, progreso.respondidas)
  await esperarQueSeAsiente(m.userId)
  const despues = await usdDe(m.userId)
  const servidas = (await servidasDe(m.userId)) - servidasAntes
  if (despues.google > 0) notasDeLaSesion.push(`ATENCIÓN: ${despues.google} fila(s) de ai_usage_log con un modelo de Google (${ES_MODELO_DE_GOOGLE}): el servidor no estaba fijado a Anthropic`)
  const registro: RegistroDeSesion = {
    fase: m.fase,
    slug: m.slug,
    materia: m.materia,
    sesion: m.sesion,
    user_id: m.userId,
    nombre: m.nombre,
    usd: Number((despues.usd - antes.usd).toFixed(6)),
    filas: despues.filas - antes.filas,
    ttfq_ms: ttfqMs,
    origen: origenDeLaSesion(servidas, despues.generacion - antes.generacion),
    servidas_nuevas: servidas,
    preguntas_respondidas: respondidas,
    ...(progreso.pedidas > 0 ? { preguntas_pedidas: progreso.pedidas } : {}),
    stock_antes: stock,
    empezo,
    termino: new Date().toISOString(),
    notas: [...notasDeLaSesion],
    ...(error ? { error } : {}),
  }
  escribir(registro)
  if (despues.google > 0) cortado = true
  if (despues.google > 0) throw new Error(`Se cortó: ${registro.notas.at(-1)}`)
  if (error) throw new Error(`La sesión «${m.sesion}» falló: ${error}`)
}

/**
 * Responde una pregunta con la primera opción (como `responderUna`) y dice si era la última: el botón que sigue dice «Ver resultados».
 * El servidor puede descartar una duplicada y mandar menos de las pedidas: no hay que esperar una que no va a llegar.
 */
async function responderUnaYVerSiEraLaUltima(p: Page): Promise<boolean | 'terminada'> {
  const siguiente = p.getByRole('button', { name: /^(Siguiente|Ver resultados)$/ })
  if (await siguiente.isVisible().catch(() => false)) {
    const era = /Ver resultados/.test(await siguiente.innerText())
    await siguiente.click()
    return era
  }
  const opciones = p.getByRole('radio')
  const campo = p.locator('input[inputmode="decimal"], input[inputmode="text"], textarea').first()
  // Si el stream trajo menos de las pedidas, «Siguiente» de la última lleva a los resultados: ahí no hay nada más que responder.
  const terminada = p.getByText(RESULTADOS.practica.insignia, { exact: true })
  await opciones.first().or(campo).first().or(terminada).first().waitFor({ state: 'visible', timeout: 20_000 })
  if (await terminada.isVisible().catch(() => false)) return 'terminada'
  if (await opciones.first().isVisible().catch(() => false)) await opciones.first().click()
  else await campo.fill('1')
  await p.getByRole('button', { name: /^(Verificar|Siguiente|Terminar)/ }).first().click()
  if (await siguiente.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false)) {
    const era = /Ver resultados/.test(await siguiente.innerText())
    await siguiente.click()
    return era
  }
  // Sin botón «Siguiente»: o terminó el quiz sin él o no hubo respuesta. Si ya no hay pregunta a la vista, era la última.
  return !(await opciones.first().or(campo).first().isVisible().catch(() => false))
}

/**
 * Contesta hasta `n` preguntas con la primera opción, frenando por el tope antes de cada una (la corrección y las pistas también gastan).
 * Corta cuando la última respuesta lleva a los resultados (puede haber menos de `n`) y anota cuántas respondió de verdad, a medida que las responde.
 */
async function responder(fase: Fase, n: number): Promise<number> {
  progreso.pedidas = n
  let hechas = 0
  for (let i = 0; i < n; i++) {
    await exigirSaldo(fase, `antes de la respuesta ${i + 1}`)
    const eraLaUltima = await responderUnaYVerSiEraLaUltima(page)
    if (eraLaUltima === 'terminada') break
    hechas += 1
    progreso.respondidas = hechas
    if (eraLaUltima) break
  }
  if (hechas < n) notasDeLaSesion.push(`el quiz trajo ${hechas} pregunta(s) de las ${n} pedidas (el servidor descartó duplicadas): se respondieron las ${hechas}`)
  return hechas
}

/** Tiempo hasta que aparece la primera pregunta (opción o campo), contado desde `desde`. */
async function primeraPregunta(desde: number): Promise<number> {
  const campo = page.locator('input[inputmode="decimal"], input[inputmode="text"], textarea').first()
  await page.getByRole('radio').first().or(campo).first().waitFor({ state: 'visible', timeout: 150_000 })
  progreso.ttfqMs = Date.now() - desde
  return progreso.ttfqMs
}

function practicarDe(p: Page): Locator {
  return contenido(p).locator('[data-practicar-a-medida]')
}

/** Destilda «Todo el programa» (en el portal arranca todo tildado) y deja la práctica sin nada elegido. */
async function limpiarLaEleccion(practicar: Locator) {
  await practicar.getByRole('checkbox', { name: 'Todo el programa', exact: true }).uncheck()
}

async function abrirLosTemas(practicar: Locator, unidad: number) {
  const ver = practicar.locator('[data-unidad]').nth(unidad).getByRole('button', { name: /^(Ver el tema|Ver los \d+ temas)$/ })
  if (await ver.count()) await ver.click()
}

type Alcance = { unidad: number } | { temas: string[] } | { primerTemaDeLaUnidad: number }

async function elegir(practicar: Locator, alcance: Alcance) {
  await limpiarLaEleccion(practicar)
  if ('unidad' in alcance) {
    await practicar.locator('[data-unidad]').nth(alcance.unidad).getByRole('checkbox').first().check()
  } else if ('primerTemaDeLaUnidad' in alcance) {
    await abrirLosTemas(practicar, alcance.primerTemaDeLaUnidad)
    await practicar.locator('[data-unidad]').nth(alcance.primerTemaDeLaUnidad).getByRole('checkbox').nth(1).check()
  } else {
    const unidades = await practicar.locator('[data-unidad]').count()
    for (let u = 0; u < unidades; u++) await abrirLosTemas(practicar, u)
    let tildados = 0
    for (const tema of alcance.temas) {
      const casilla = practicar.getByRole('checkbox', { name: tema, exact: true })
      if ((await casilla.count()) === 0) {
        notasDeLaSesion.push(`el tema flojo «${tema}» no está en la lista de la práctica`)
        continue
      }
      await casilla.first().check()
      tildados += 1
    }
    if (tildados === 0) throw new Error('ninguno de los temas flojos está en la lista de la práctica')
  }
}

/** Una práctica de 10 sobre lo que elige `alcance`: devuelve el tiempo hasta la primera pregunta y cuántas respondió. */
async function practicar(fase: Fase, materiaId: number, alcance: Alcance, unidadesDisponibles?: number) {
  await page.goto(`/autodidacta/${materiaId}`)
  await esperarHidratacion(page)
  await expect(page.getByRole('heading', { name: 'Elegí qué practicar' })).toBeVisible()
  const bloque = practicarDe(page)
  if ('unidad' in alcance && unidadesDisponibles !== undefined && alcance.unidad >= unidadesDisponibles) {
    notasDeLaSesion.push(`la materia tiene ${unidadesDisponibles} unidad(es): no hay unidad ${alcance.unidad + 1}; no se hizo esta práctica`)
    return { ttfqMs: null, respondidas: 0 }
  }
  await elegir(bloque, alcance)
  await bloque.getByRole('textbox', { name: /^Otra cantidad/ }).fill(String(PREGUNTAS_POR_PRACTICA))
  await exigirSaldo(fase, 'antes de pedir la práctica')
  const boton = bloque.getByRole('button', { name: `Empezar con ${PREGUNTAS_POR_PRACTICA} preguntas` })
  const desde = Date.now()
  await boton.click()
  const ttfqMs = await primeraPregunta(desde)
  const respondidas = await responder(fase, PREGUNTAS_POR_PRACTICA)
  await esperarHidratacion(page)
  return { ttfqMs, respondidas }
}

/** El diagnóstico de la materia (tarjeta opcional del portal): la cantidad sale del texto de la tarjeta. */
async function diagnosticar(fase: Fase, materiaId: number) {
  await page.goto(`/autodidacta/${materiaId}`)
  await esperarHidratacion(page)
  const tarjeta = contenido(page).locator('section[aria-labelledby="diagnostico-opcional"]')
  await expect(tarjeta).toBeVisible()
  const cuantas = Number((await tarjeta.innerText()).match(/(\d+) preguntas?/)?.[1] ?? 0)
  if (cuantas === 0) throw new Error('no se pudo leer cuántas preguntas tiene el diagnóstico')
  await exigirSaldo(fase, 'antes de pedir el diagnóstico')
  const desde = Date.now()
  await tarjeta.getByRole('button', { name: /^Hacer el diagnóstico/ }).click()
  const ttfqMs = await primeraPregunta(desde)
  const respondidas = await responder(fase, cuantas)
  await esperarHidratacion(page)
  return { ttfqMs, respondidas }
}

/** Los temas flojos del diagnóstico, de lo que guardó la app (`autodidacta_resultados`); espera a que el guardado llegue. */
async function flojosDelDiagnostico(userId: string, materiaId: number): Promise<string[]> {
  let filas: { por_tema: { tema: string; correctas: number; total: number }[] }[] = []
  await expect
    .poll(
      async () => {
        filas = (await sql!`SELECT por_tema FROM autodidacta_resultados WHERE user_id = ${userId} AND program_id = ${materiaId} AND tipo = 'diagnostico' ORDER BY creado_el DESC LIMIT 1`) as typeof filas
        return filas.length
      },
      { timeout: 45_000, message: 'el diagnóstico no quedó guardado en autodidacta_resultados' },
    )
    .toBeGreaterThan(0)
  return temasFlojos(filas[0].por_tema)
}

async function unidadesDeLaMateria(materiaId: number): Promise<number> {
  await page.goto(`/autodidacta/${materiaId}`)
  await esperarHidratacion(page)
  await expect(page.getByRole('heading', { name: 'Elegí qué practicar' })).toBeVisible()
  return practicarDe(page).locator('[data-unidad]').count()
}

/** Entra por la portada del instituto, abre la materia como invitado nuevo y devuelve su id y el de su materia. */
async function entrarComoInvitado(materia: string, nombre: string) {
  await contextoNuevo()
  const respuesta = await page.goto(`/i/${SLUG_DEL_INSTITUTO}`)
  expect(respuesta?.status(), 'la portada devolvió 404: falta MAESTRIA_PORTAL_INSTITUCION=1 o el seed del instituto').toBe(200)
  await esperarHidratacion(page)
  await llegarA(page, materia)
  await page.getByRole('button', { name: new RegExp(`^${materia}`) }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Tu nombre', { exact: true }).fill(nombre)
  await dialogo.getByRole('button', { name: `Entrar a ${materia}` }).click()
  await page.waitForURL(/\/autodidacta\/\d+$/, { timeout: 60_000 })
  const materiaId = Number(page.url().match(/autodidacta\/(\d+)/)?.[1])
  expect(materiaId).toBeGreaterThan(0)
  const [m] = (await sql!`SELECT user_id FROM teacher_programs WHERE id = ${materiaId}`) as { user_id: string }[]
  expect(m?.user_id).toBeTruthy()
  return { materiaId, userId: m.user_id }
}

/**
 * Las claves de IA que el servidor de staging lee de `.env.staging.local` (el proceso de Playwright no las tiene): sin una, `lib/modelos-ia`
 * cae a Google, y la guardia tiene que ver lo mismo que el servidor. Solo se mira si están (por nombre): el valor nunca se lee ni se imprime.
 */
function clavesDelServidor(): Record<string, string> {
  const archivo = ['.env.staging.local', '../../../.env.staging.local'].find((a) => existsSync(a))
  if (!archivo) return {}
  const texto = readFileSync(archivo, 'utf8')
  const salida: Record<string, string> = {}
  // Solo si está y no está vacía: el valor nunca se carga (la guardia decide el proveedor por presencia).
  for (const nombre of ['ANTHROPIC_API_KEY', 'AI_GATEWAY_API_KEY']) {
    if (new RegExp(`^${nombre}=["']?[^\\s"']+`, 'm').test(texto)) salida[nombre] = 'presente'
  }
  return salida
}

test.beforeAll(async ({ browser }) => {
  if (!HAY_FASE) return
  // La guardia de modelos, ANTES de la primera pregunta: variables y a quién resuelven de verdad el generador y el verificador.
  const env = entornoDeLaMedicion({ ...process.env, ...clavesDelServidor() })
  exigirVariablesDeAnthropic(env)
  await exigirSinGoogle(env).catch((e: Error) => {
    // Si `lib/modelos-ia` no se puede cargar acá, la guardia de variables ya corrió; las filas de `ai_usage_log` hacen el resto (cada sesión corta si ve un modelo de Google).
    if (/Google/.test(e.message)) throw e
    console.warn(`[com2h] no se pudo resolver el modelo con lib/modelos-ia (${e.message.split('\n')[0]}); sigue la guardia de variables y la de ai_usage_log`)
  })
  sql = await sqlDeStaging()
  navegador = browser
  await contextoNuevo()
})

// NO se borra nada al final: `ai_usage_log` se va en cascada con el usuario. La limpieza es `scripts/qa/com2h-limpiar.ts`, después del resumen.
test.afterAll(async () => {
  await contexto?.close()
})

if (HAY_FASE) {
  const fase = FASE as Fase
  const invitados = invitadosDeLaFase(fase, MATERIAS_PEDIDAS)
  const sesiones = sesionesDe(fase)
  test.beforeEach(() => {
    test.skip(cortado, 'la fase se cortó (tope de gasto o un modelo de Google): no se sigue')
  })
  const MATERIAS = Object.fromEntries(invitados.map((i) => [i.slug, i.nombre]))

  test(`0 · la fase «${fase}»: el servidor no resuelve a Google y queda saldo (tope USD ${TOPES_USD[fase]})`, async () => {
    await exigirSaldo(fase, 'al empezar')
    expect(Object.keys(MATERIAS).length).toBeGreaterThan(0)
  })

  invitados.forEach((invitado, indice) => {
    test.describe(`invitado ${indice + 1} de ${invitados.length} · ${invitado.nombre}`, () => {
      let userId = ''
      let materiaId = 0
      let nombre = ''
      let flojos: string[] = []
      let unidades = 0
      const meta = (sesion: Sesion) => ({ fase, slug: invitado.slug, materia: invitado.nombre, sesion, userId, nombre })

      test('entra por la interfaz del portal', async () => {
        test.setTimeout(120_000)
        await exigirSaldo(fase, 'antes de entrar')
        nombre = NOMBRE_DE_LA_FASE_EN_EL_INVITADO(fase, (await siguienteN(fase)))
        const entrada = await entrarComoInvitado(invitado.nombre, nombre)
        userId = entrada.userId
        materiaId = entrada.materiaId
        unidades = await unidadesDeLaMateria(materiaId)
        expect(unidades, 'la materia no muestra unidades para practicar').toBeGreaterThan(0)
      })

      for (const sesion of sesiones) {
        test(`sesión «${sesion}»`, async () => {
          test.skip(!userId, 'no entró el invitado')
          test.setTimeout(600_000)
          await medirSesion(meta(sesion), async () => {
            if (sesion === 'diagnostico') {
              const hecho = await diagnosticar(fase, materiaId)
              flojos = await flojosDelDiagnostico(userId, materiaId)
              if (flojos.length < 3) notasDeLaSesion.push(`el diagnóstico dejó ${flojos.length} tema(s) con datos: «lo flojo» cubre lo que hay`)
              return hecho
            }
            if (sesion === 'unidad-1' || sesion === 'unidad-2' || sesion === 'unidad-3') {
              const u = Number(sesion.slice(-1)) - 1
              if (u >= unidades) {
                notasDeLaSesion.push(`la materia tiene ${unidades} unidad(es): no hay «${sesion}», se cubrió lo que hay`)
                return { ttfqMs: null, respondidas: 0 }
              }
              return practicar(fase, materiaId, { unidad: u }, unidades)
            }
            if (sesion === 'lo-flojo') {
              if (flojos.length === 0) {
                // Sin diagnóstico en esta corrida (se reanudó): se lee de lo guardado.
                flojos = await flojosDelDiagnostico(userId, materiaId)
              }
              return practicar(fase, materiaId, { temas: flojos })
            }
            // intenso-1..3: siempre el primer tema de la unidad 1, para vaciar su stock y forzar la reposición.
            return practicar(fase, materiaId, { primerTemaDeLaUnidad: 0 })
          })
        })
      }
    })
  })

  test('9 · resumen de lo escrito (no es un resultado: es lo que dejó la fase)', async () => {
    let archivos: string[] = []
    try {
      archivos = readdirSync(SALIDA).filter((a) => a.startsWith(`${fase}-`) && a.endsWith('.json'))
    } catch {
      archivos = []
    }
    expect(archivos.length, `no hay JSON de la fase «${fase}» en ${SALIDA}`).toBeGreaterThan(0)
    const registros = archivos.map((a) => JSON.parse(readFileSync(join(SALIDA, a), 'utf8')) as RegistroDeSesion)
    const total = registros.reduce((s, r) => s + r.usd, 0)
    const gastado = await gastadoPorFase()
    console.log(`[com2h] fase «${fase}»: ${registros.length} sesión(es) escritas · USD ${total.toFixed(4)} (suma de sesiones) · ${JSON.stringify(gastado)} (suma de ai_usage_log por fase) · salida ${SALIDA}`)
    console.log('[com2h] Siguiente: `npx tsx scripts/qa/com2h-resumen.ts --env=staging` y, después, `npx tsx scripts/qa/com2h-limpiar.ts --env=staging --borrar`.')
  })
}
