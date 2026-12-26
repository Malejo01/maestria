/**
 * COM2h · Las piezas PURAS de la medición del costo por alumno gratis (sin base, sin red, sin IA): las usan el spec
 * `e2e/com2h-medir-costo.spec.ts`, el resumen `com2h-resumen.ts` y el limpiador `com2h-limpiar.ts`, y las prueba `com2h-medicion.test.ts`.
 *
 * LA REGLA (docs/tandas/tanda-com-2026-12-22-plan.md, «COM2h») se escribió antes de medir y NO se cambia después de ver los números:
 *   - antes  = promedio, entre los invitados, de su costo en las 5 sesiones de la materia (1 diagnóstico + 4 prácticas de 10);
 *   - después = lo DIRECTO (el mismo promedio, sin el «intenso») + lo AMORTIZADO (costo del banco de la materia ÷ A, A = 30);
 *     también se informa con A = 10 y A = 90;
 *   - PASA si, con A = 30, después <= 25 % de antes y lo directo de después <= 10 % de antes.
 *   - Topes de gasto, sin pasarse plata de una parte a otra: antes 0,6 · banco 2,5 · después 0,4 (el «intenso» va dentro de los 0,4).
 */
import { exigirModelosAnthropic, HAIKU, SONNET } from './medir-claves'

export type Fase = 'antes' | 'despues' | 'intenso'
export const FASES: readonly Fase[] = ['antes', 'despues', 'intenso']

export const PROGRAMAS = [
  { slug: 'demoanali1', nombre: 'Análisis Matemático I' },
  { slug: 'democssoc', nombre: 'Ciencias Sociales y su Didáctica' },
] as const
export type Slug = (typeof PROGRAMAS)[number]['slug']

/** La regla. No se toca. */
export const REGLA = {
  /** El A de la decisión: alumnos gratis por materia por mes (un curso). */
  aDeLaRegla: 30,
  /** También se informan. */
  amortizaciones: [10, 30, 90] as readonly number[],
  /** Con A = 30, después <= 25 % de antes. */
  maximoTotalPct: 25,
  /** Lo directo de después <= 10 % de antes. */
  maximoDirectoPct: 10,
} as const

/** Los topes de gasto por fase, en USD. El intenso cuenta dentro de los de «después». */
export const TOPES_USD: Record<Fase, number> = { antes: 0.6, despues: 0.4, intenso: 0.4 }
export const TOPE_DEL_BANCO_USD = 2.5
export const TOPE_TOTAL_USD = 3.5

/** Qué fases suman contra el tope de cada una: el intenso y el «después» comparten los 0,4. */
export const FASES_QUE_SUMAN: Record<Fase, readonly Fase[]> = { antes: ['antes'], despues: ['despues', 'intenso'], intenso: ['despues', 'intenso'] }

export function esFase(valor: string | undefined): valor is Fase {
  return valor === 'antes' || valor === 'despues' || valor === 'intenso'
}

/** Lo que gasta una fase contra su tope: la suma de las fases que comparten tope. */
export function saldoDeLaFase(fase: Fase, gastadoPorFase: Partial<Record<Fase, number>>): { gastado: number; tope: number; ok: boolean } {
  const gastado = FASES_QUE_SUMAN[fase].reduce((s, f) => s + (gastadoPorFase[f] ?? 0), 0)
  const tope = TOPES_USD[fase]
  return { gastado, tope, ok: gastado < tope }
}

export const NOMBRE_DE_LA_FASE_EN_EL_INVITADO = (fase: Fase, n: number) => `stg-com2h-${fase}-${n}`

/** El `<n>` del siguiente invitado: sigue al ÚLTIMO que exista (no a la cuenta), así una corrida parcial no pisa ni repite un número. */
export function siguienteNDeLosNombres(fase: Fase, nombres: readonly string[]): number {
  const prefijo = `stg-com2h-${fase}-`
  const ns = nombres.filter((x) => x.startsWith(prefijo)).map((x) => Number(x.slice(prefijo.length))).filter((n) => Number.isInteger(n) && n > 0)
  return ns.length === 0 ? 1 : Math.max(...ns) + 1
}

/**
 * `COM2H_MATERIAS`: slugs separados por coma que limitan las materias de la fase (vacío o sin definir = todas).
 * Un slug que no existe es un error (no se corre media fase por un error de tipeo).
 */
export function materiasPedidas(valor: string | undefined): Slug[] | null {
  const pedidos = (valor ?? '').split(',').map((x) => x.trim()).filter(Boolean)
  if (pedidos.length === 0) return null
  const validos = PROGRAMAS.map((p) => p.slug) as readonly string[]
  const malos = pedidos.filter((x) => !validos.includes(x))
  if (malos.length > 0) throw new Error(`COM2H_MATERIAS tiene slug(s) que no existen: ${malos.join(', ')} (válidos: ${validos.join(', ')}).`)
  return [...new Set(pedidos)] as Slug[]
}

/** Quiénes entran en cada fase: «antes» 1 por materia, «después» 2 por materia, «intenso» 1 (en la materia cuantitativa, que tiene 15 por tema). */
export function invitadosDeLaFase(fase: Fase, materias: readonly Slug[] | null = null): { slug: Slug; nombre: string }[] {
  const [anali, soc] = PROGRAMAS
  const todos: { slug: Slug; nombre: string }[] = fase === 'antes' ? [anali, soc] : fase === 'despues' ? [anali, anali, soc, soc] : [anali]
  return materias ? todos.filter((i) => materias.includes(i.slug)) : todos
}

/** Las sesiones de una materia en la fase. El intenso no hace diagnóstico: son 3 prácticas de 10 de un solo tema. */
export const SESIONES_NORMALES = ['diagnostico', 'unidad-1', 'unidad-2', 'unidad-3', 'lo-flojo'] as const
export const SESIONES_DEL_INTENSO = ['intenso-1', 'intenso-2', 'intenso-3'] as const
export type Sesion = (typeof SESIONES_NORMALES)[number] | (typeof SESIONES_DEL_INTENSO)[number]
export const sesionesDe = (fase: Fase): readonly Sesion[] => (fase === 'intenso' ? SESIONES_DEL_INTENSO : SESIONES_NORMALES)

export const PREGUNTAS_POR_PRACTICA = 10
export const TEMAS_FLOJOS = 3

/** Los `n` temas con menos aciertos del diagnóstico (por proporción; a igualdad, menos aciertos absolutos y por nombre). Sin total no cuenta. */
export function temasFlojos(porTema: readonly { tema: string; correctas: number; total: number }[], n = TEMAS_FLOJOS): string[] {
  return porTema
    .filter((t) => t.total > 0)
    .map((t) => ({ ...t, p: t.correctas / t.total }))
    .sort((a, b) => a.p - b.p || a.correctas - b.correctas || a.tema.localeCompare(b.tema, 'es'))
    .slice(0, n)
    .map((t) => t.tema)
}

export type Origen = 'banco' | 'ia' | 'mixto' | 'sin_preguntas'

/**
 * Los `endpoint` de `ai_usage_log` que son generar preguntas: `/api/generate-quiz` los anota con el BUCKET del límite
 * (`autodidacta` en el portal, `quiz_generation` fuera de él; `lib/ai-usage.ts` `startAiUsage`), nunca con la ruta.
 * `verificar_pregunta` (una fila por llamada del verificador) y `feedback` (corrección, pista) NO cuentan: no prueban que se generó.
 */
export const ENDPOINTS_DE_GENERACION: readonly string[] = ['autodidacta', 'quiz_generation']

/** De dónde salieron las preguntas: servidas del banco nuevas y filas de generación (`ENDPOINTS_DE_GENERACION`) de esa sesión. */
export function origenDeLaSesion(servidasNuevas: number, filasDeGeneracion: number): Origen {
  if (servidasNuevas > 0) return filasDeGeneracion > 0 ? 'mixto' : 'banco'
  return filasDeGeneracion > 0 ? 'ia' : 'sin_preguntas'
}

export interface RegistroDeSesion {
  fase: Fase
  slug: Slug
  materia: string
  sesion: Sesion
  /** `users.id` del invitado: con él se lee `ai_usage_log`. */
  user_id: string
  /** El nombre ficticio del invitado (`stg-com2h-<fase>-<n>`). */
  nombre: string
  usd: number
  filas: number
  ttfq_ms: number | null
  origen: Origen
  servidas_nuevas: number
  preguntas_respondidas: number
  stock_antes: number | null
  empezo: string
  termino: string
  notas: string[]
  error?: string
  /** Cuántas preguntas se pidieron (puede llegar menos: el servidor descarta duplicadas). */
  preguntas_pedidas?: number
}

/** Una sesión con `error` pero con preguntas respondidas y costo se cuenta (con nota); una sin eso, no. */
export const sesionCuenta = (r: Pick<RegistroDeSesion, 'error' | 'preguntas_respondidas' | 'usd'>): boolean => !r.error || (r.preguntas_respondidas > 0 && r.usd > 0)

/** Guardia de modelos, parte de variables: el uso de generar y el de verificar tienen que ser de Anthropic. Lanza con el nombre del que no. */
export function exigirVariablesDeAnthropic(env: Record<string, string | undefined> = process.env): void {
  exigirModelosAnthropic(env)
}

/** El entorno de la medición: lo que el servidor de `dev-staging-claude.sh` fija (Haiku para generar, Sonnet para verificar), sin pisar lo que ya esté fijado. */
export function entornoDeLaMedicion(base: Record<string, string | undefined> = process.env): Record<string, string | undefined> {
  const env = { ...base }
  env.MAESTRIA_MODELO_GENERAR_CUESTIONARIO ??= HAIKU
  env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA ??= SONNET
  env.MAESTRIA_MODELO_RESPALDO ??= 'ninguno'
  return env
}

/**
 * La guardia completa (el molde es `exigirSinGoogle` de medir-cortas-con-ia): las variables, y a quién resuelven de verdad
 * `generar_cuestionario` y `verificar_pregunta` según `lib/modelos-ia`. Lanza ANTES de la primera pregunta si alguno es Google.
 */
export async function exigirSinGoogle(env: Record<string, string | undefined> = entornoDeLaMedicion()): Promise<{ generar: string; verificar: string }> {
  exigirVariablesDeAnthropic(env)
  const { idModeloPara, modeloPara } = await import('../../lib/modelos-ia')
  for (const uso of ['generar_cuestionario', 'verificar_pregunta'] as const) {
    if (modeloPara(uso, {}, env).proveedor === 'google') {
      throw new Error(`El uso «${uso}» resuelve a Google: la medición real no corre (la tanda tiene Gemini en USD 0).`)
    }
  }
  return { generar: idModeloPara('generar_cuestionario', env), verificar: idModeloPara('verificar_pregunta', env) }
}

/** Una fila de `ai_usage_log` con un modelo de Google: la prueba, ya hecha la llamada, de que el servidor no estaba bien fijado. */
export const ES_MODELO_DE_GOOGLE = /gemini|google/i

// ─── El resumen ──────────────────────────────────────────────────────────────

export interface Alumno {
  userId: string
  fase: Fase
  slug: Slug
  /** Costo de TODAS sus filas de `ai_usage_log`. */
  usd: number
  /** Tiene todas las sesiones de su fase. `undefined` se toma como completo. */
  completo?: boolean
}

export interface BancoDeMateria {
  slug: Slug
  /** `banco_programa_lotes.gastado_usd`, sumado. */
  usd: number
  lotes: number
  preguntasNuevas: number
  descartadas: number
}

export const promedio = (xs: readonly number[]): number => (xs.length === 0 ? 0 : xs.reduce((s, x) => s + x, 0) / xs.length)

export function mediana(xs: readonly number[]): number {
  if (xs.length === 0) return 0
  const o = [...xs].sort((a, b) => a - b)
  const m = Math.floor(o.length / 2)
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2
}

export interface CostoPorA {
  a: number
  amortizado: number
  despues: number
  /** `null` si «antes» es 0 (no se puede dividir: no hay con qué comparar). */
  pctDeAntes: number | null
}

export interface FilaDeMateria {
  slug: Slug
  nombre: string
  nAntes: number
  nDespues: number
  /** Invitados que NO entraron en el promedio por tener sesiones sin hacer. */
  excluidosAntes?: number
  excluidosDespues?: number
  /** `true` si no hay ningún invitado completo y el promedio es de los parciales (no vale para el veredicto). */
  parcialAntes?: boolean
  parcialDespues?: boolean
  antes: number
  directo: number
  bancoUsd: number
  /** Lo directo como % de antes. */
  pctDirecto: number | null
  porA: CostoPorA[]
}

const pct = (x: number, de: number): number | null => (de > 0 ? (x / de) * 100 : null)

export function filaDeMateria(slug: Slug, alumnos: readonly Alumno[], banco: BancoDeMateria | undefined, amortizaciones: readonly number[] = REGLA.amortizaciones): FilaDeMateria {
  const deLaFase = (fase: Fase) => alumnos.filter((a) => a.slug === slug && a.fase === fase)
  // Solo invitados completos; si no hay ninguno, lo que hay, marcado «parcial». Nada se inventa ni se extrapola.
  const elegir = (xs: readonly Alumno[]) => {
    const completos = xs.filter((a) => a.completo !== false)
    return completos.length > 0 || xs.length === 0 ? { usados: completos, parcial: false, excluidos: xs.length - completos.length } : { usados: xs, parcial: true, excluidos: 0 }
  }
  const eAntes = elegir(deLaFase('antes'))
  const eDespues = elegir(deLaFase('despues'))
  const antes = eAntes.usados.map((a) => a.usd)
  const despues = eDespues.usados.map((a) => a.usd)
  const a0 = promedio(antes)
  const directo = promedio(despues)
  const bancoUsd = banco?.usd ?? 0
  return {
    slug,
    nombre: PROGRAMAS.find((p) => p.slug === slug)?.nombre ?? slug,
    nAntes: antes.length,
    nDespues: despues.length,
    excluidosAntes: eAntes.excluidos,
    excluidosDespues: eDespues.excluidos,
    parcialAntes: eAntes.parcial,
    parcialDespues: eDespues.parcial,
    antes: a0,
    directo,
    bancoUsd,
    pctDirecto: pct(directo, a0),
    porA: amortizaciones.map((a) => {
      const amortizado = bancoUsd / a
      return { a, amortizado, despues: directo + amortizado, pctDeAntes: pct(directo + amortizado, a0) }
    }),
  }
}

export type Veredicto = 'pasa' | 'no_pasa' | 'sin_datos'

/** La regla aplicada a una fila (con A = 30). `sin_datos` si falta «antes» o «después». */
export function veredictoDeLaFila(f: FilaDeMateria): { veredicto: Veredicto; totalPct: number | null; directoPct: number | null } {
  const cuando = f.porA.find((x) => x.a === REGLA.aDeLaRegla)
  const totalPct = cuando?.pctDeAntes ?? null
  const directoPct = f.pctDirecto
  if (f.parcialAntes || f.parcialDespues || f.nAntes === 0 || f.nDespues === 0 || totalPct === null || directoPct === null) return { veredicto: 'sin_datos', totalPct, directoPct }
  const pasa = totalPct <= REGLA.maximoTotalPct && directoPct <= REGLA.maximoDirectoPct
  return { veredicto: pasa ? 'pasa' : 'no_pasa', totalPct, directoPct }
}

export interface Resultado {
  filas: FilaDeMateria[]
  /** El promedio de las materias (cada materia pesa igual). */
  global: FilaDeMateria
  veredictoGlobal: ReturnType<typeof veredictoDeLaFila>
  veredictoPorMateria: Record<string, ReturnType<typeof veredictoDeLaFila>>
  /** `pasa` solo si pasa el global Y cada materia; `no_pasa` si falla cualquiera; `sin_datos` si falta alguno. */
  veredicto: Veredicto
}

export function calcular(alumnos: readonly Alumno[], bancos: readonly BancoDeMateria[], amortizaciones: readonly number[] = REGLA.amortizaciones): Resultado {
  const filas = PROGRAMAS.map((p) => filaDeMateria(p.slug, alumnos, bancos.find((b) => b.slug === p.slug), amortizaciones))
  const conDatos = filas.filter((f) => f.nAntes > 0 && f.nDespues > 0)
  const base = conDatos.length > 0 ? conDatos : filas
  const antes = promedio(base.map((f) => f.antes))
  const directo = promedio(base.map((f) => f.directo))
  const bancoUsd = promedio(base.map((f) => f.bancoUsd))
  const global: FilaDeMateria = {
    slug: PROGRAMAS[0].slug,
    nombre: 'Promedio de las dos materias',
    nAntes: filas.reduce((s, f) => s + f.nAntes, 0),
    nDespues: filas.reduce((s, f) => s + f.nDespues, 0),
    parcialAntes: base.some((f) => f.parcialAntes),
    parcialDespues: base.some((f) => f.parcialDespues),
    antes,
    directo,
    bancoUsd,
    pctDirecto: pct(directo, antes),
    porA: amortizaciones.map((a) => {
      const amortizado = bancoUsd / a
      return { a, amortizado, despues: directo + amortizado, pctDeAntes: pct(directo + amortizado, antes) }
    }),
  }
  const veredictoPorMateria = Object.fromEntries(filas.map((f) => [f.slug, veredictoDeLaFila(f)]))
  const veredictoGlobal = veredictoDeLaFila(global)
  const todos = [veredictoGlobal.veredicto, ...Object.values(veredictoPorMateria).map((v) => v.veredicto)]
  const veredicto: Veredicto = todos.includes('sin_datos') ? 'sin_datos' : todos.every((v) => v === 'pasa') ? 'pasa' : 'no_pasa'
  return { filas, global, veredictoGlobal, veredictoPorMateria, veredicto }
}

/** Los alumnos de los registros: un `user_id` por invitado; su costo es el de `ai_usage_log` si hay, y si no (ya limpiado) la suma de sus JSON. */
export function alumnosDeLosRegistros(registros: readonly RegistroDeSesion[], usdDeLaBase: ReadonlyMap<string, number>): { alumnos: Alumno[]; sinBase: string[] } {
  const porUsuario = new Map<string, RegistroDeSesion[]>()
  for (const r of registros) porUsuario.set(r.user_id, [...(porUsuario.get(r.user_id) ?? []), r])
  const sinBase: string[] = []
  const alumnos = [...porUsuario.entries()].map(([userId, rs]) => {
    const deLaBase = usdDeLaBase.get(userId)
    if (deLaBase === undefined) sinBase.push(userId)
    const hechas = new Set(rs.filter(sesionCuenta).map((r) => r.sesion))
    const completo = sesionesDe(rs[0].fase).every((x) => hechas.has(x))
    return { userId, fase: rs[0].fase, slug: rs[0].slug, usd: deLaBase ?? rs.reduce((s, r) => s + r.usd, 0), completo }
  })
  return { alumnos, sinBase }
}

/** Cuántas sesiones le faltan a un invitado para tener sus 5 (o 3, el intenso). */
export function sesionesFaltantes(registros: readonly RegistroDeSesion[]): Record<string, Sesion[]> {
  const faltan: Record<string, Sesion[]> = {}
  const porUsuario = new Map<string, RegistroDeSesion[]>()
  for (const r of registros) porUsuario.set(r.user_id, [...(porUsuario.get(r.user_id) ?? []), r])
  for (const [id, rs] of porUsuario) {
    const hechas = new Set(rs.filter(sesionCuenta).map((r) => r.sesion))
    const f = sesionesDe(rs[0].fase).filter((s) => !hechas.has(s))
    if (f.length > 0) faltan[id] = [...f]
  }
  return faltan
}

export const usd = (n: number, dec = 4): string => `USD ${n.toFixed(dec).replace('.', ',')}`
export const porcentaje = (n: number | null): string => (n === null ? 'n/d' : `${n.toFixed(1).replace('.', ',')} %`)
