/**
 * Tanda BG · BG1 — Topes de IA por plan, en OBSERVACIÓN. Módulo puro, sin imports.
 *
 * Dada una tabla de topes (por plan y por uso) y el consumo de cada docente, dice
 * quién «pasaría» el tope. NUNCA bloquea a nadie: nada de acá se usa en el camino
 * de una llamada de IA. Se calcula a demanda (en /admin y en el script de lectura)
 * a partir de `ai_usage_log`, así que no suma latencia ni escribe nada.
 *
 * La válvula es `MAESTRIA_TOPES_POR_PLAN`: sólo `observar` o `1` la prenden. Sin
 * definir (o con cualquier otro valor) no se calcula ni se muestra nada.
 */

export type GrupoDePlan = 'gratis' | 'pago'
export const GRUPOS_DE_PLAN: readonly GrupoDePlan[] = ['gratis', 'pago']

/** Un tope. Cada campo es opcional: sin campo, ese eje no tiene tope. */
export interface Tope {
  usdPorDia?: number
  usdPorSemana?: number
  llamadasPorDia?: number
}

export interface TopesDelPlan {
  /** Tope sobre todo lo que gasta el docente en el día/semana (todos los usos juntos). */
  total: Tope
  /** Tope de cada uso que no figure en `porUso`. */
  porUsoPorDefecto: Tope
  porUso?: Record<string, Tope>
}

export type TablaDeTopes = Record<GrupoDePlan, TopesDelPlan>

/**
 * PROVISORIO: estos números son de partida, no salen de datos. El lead los
 * reemplaza con lo que dé `scripts/qa/consumo-agregado.ts` sobre producción
 * (p90/p99 por día y semana, ver docs/calidad/topes-por-plan-2026-12.md).
 */
export const TOPES_PROVISORIOS: TablaDeTopes = {
  gratis: {
    total: { usdPorDia: 0.25, usdPorSemana: 1 },
    porUsoPorDefecto: { usdPorDia: 0.15, llamadasPorDia: 30 },
  },
  pago: {
    total: { usdPorDia: 1, usdPorSemana: 4 },
    porUsoPorDefecto: { usdPorDia: 0.6, llamadasPorDia: 100 },
  },
}

export const PROVISORIO = true

export const USO_TOTAL = '*'

type Env = Record<string, string | undefined>

/** La válvula: sólo `observar` o `1` la prenden. */
export function topesEnObservacion(env: Env = process.env): boolean {
  const v = env.MAESTRIA_TOPES_POR_PLAN?.trim().toLowerCase()
  return v === 'observar' || v === '1'
}

/** `plan_nivel` 0 (o vacío) es gratis; 1 a 5, pago. */
export function grupoDePlan(nivel: unknown): GrupoDePlan {
  const n = Number(nivel)
  return Number.isFinite(n) && n >= 1 ? 'pago' : 'gratis'
}

export interface FilaDeConsumo {
  /** Opaco: sólo sirve para distinguir docentes entre sí. Nunca se imprime en el script. */
  docente: string
  plan: unknown
  uso: string
  /** AAAA-MM-DD, día de Argentina. */
  dia: string
  usd: number
  llamadas: number
}

export interface ConsumoMaximo {
  usdDia: number
  usdSemana: number
  llamadasDia: number
}

const MS_DIA = 86_400_000

/** El lunes de la semana de `dia` (AAAA-MM-DD), como AAAA-MM-DD. */
export function lunesDe(dia: string): string {
  const t = Date.parse(`${dia}T00:00:00Z`)
  const desdeLunes = (new Date(t).getUTCDay() + 6) % 7
  return new Date(t - desdeLunes * MS_DIA).toISOString().slice(0, 10)
}

/** Los máximos por día y por semana de un conjunto de filas de UN docente (y un uso, o todos). */
export function consumoMaximo(filas: readonly FilaDeConsumo[]): ConsumoMaximo {
  const porDia = new Map<string, { usd: number; llamadas: number }>()
  const porSemana = new Map<string, number>()
  for (const f of filas) {
    const d = porDia.get(f.dia) ?? { usd: 0, llamadas: 0 }
    d.usd += f.usd
    d.llamadas += f.llamadas
    porDia.set(f.dia, d)
    const s = lunesDe(f.dia)
    porSemana.set(s, (porSemana.get(s) ?? 0) + f.usd)
  }
  return {
    usdDia: Math.max(0, ...[...porDia.values()].map((d) => d.usd)),
    usdSemana: Math.max(0, ...porSemana.values()),
    llamadasDia: Math.max(0, ...[...porDia.values()].map((d) => d.llamadas)),
  }
}

export type EjeDelTope = 'usdPorDia' | 'usdPorSemana' | 'llamadasPorDia'

/** Qué ejes del tope se pasó el consumo (vacío: no lo pasaría). Pasar es estrictamente mayor. */
export function ejesPasados(tope: Tope, consumo: ConsumoMaximo): EjeDelTope[] {
  const ejes: EjeDelTope[] = []
  if (tope.usdPorDia !== undefined && consumo.usdDia > tope.usdPorDia) ejes.push('usdPorDia')
  if (tope.usdPorSemana !== undefined && consumo.usdSemana > tope.usdPorSemana) ejes.push('usdPorSemana')
  if (tope.llamadasPorDia !== undefined && consumo.llamadasDia > tope.llamadasPorDia) ejes.push('llamadasPorDia')
  return ejes
}

export const pasariaElTope = (tope: Tope, consumo: ConsumoMaximo): boolean => ejesPasados(tope, consumo).length > 0

export function topeDeUso(tabla: TablaDeTopes, grupo: GrupoDePlan, uso: string): Tope {
  if (uso === USO_TOTAL) return tabla[grupo].total
  return tabla[grupo].porUso?.[uso] ?? tabla[grupo].porUsoPorDefecto
}

export interface PasosPorGrupoYUso {
  grupo: GrupoDePlan
  /** `*` es el total de todos los usos. */
  uso: string
  /** Docentes del grupo con algún consumo en la ventana. */
  docentesActivos: number
  /** Cuántos pasarían el tope de ese uso. */
  pasarian: number
}

/**
 * Cuántos docentes pasarían cada tope, por grupo de plan y por uso, mirando sólo
 * las filas con `dia >= desdeDia`. Un docente cuenta en el grupo de su plan actual.
 */
export function resumenDePasos(filas: readonly FilaDeConsumo[], tabla: TablaDeTopes, desdeDia: string): PasosPorGrupoYUso[] {
  const enVentana = filas.filter((f) => f.dia >= desdeDia)
  const porDocente = new Map<string, FilaDeConsumo[]>()
  for (const f of enVentana) porDocente.set(f.docente, [...(porDocente.get(f.docente) ?? []), f])

  const celdas = new Map<string, PasosPorGrupoYUso>()
  const celda = (grupo: GrupoDePlan, uso: string) => {
    const k = `${grupo}|${uso}`
    let c = celdas.get(k)
    if (!c) celdas.set(k, (c = { grupo, uso, docentesActivos: 0, pasarian: 0 }))
    return c
  }

  for (const propias of porDocente.values()) {
    const grupo = grupoDePlan(propias[0].plan)
    const usos = new Set(propias.map((f) => f.uso))
    const total = celda(grupo, USO_TOTAL)
    total.docentesActivos++
    if (pasariaElTope(topeDeUso(tabla, grupo, USO_TOTAL), consumoMaximo(propias))) total.pasarian++
    for (const uso of usos) {
      const c = celda(grupo, uso)
      c.docentesActivos++
      if (pasariaElTope(topeDeUso(tabla, grupo, uso), consumoMaximo(propias.filter((f) => f.uso === uso)))) c.pasarian++
    }
  }
  return [...celdas.values()].sort((a, b) => a.grupo.localeCompare(b.grupo) || (a.uso === USO_TOTAL ? -1 : b.uso === USO_TOTAL ? 1 : a.uso.localeCompare(b.uso)))
}

/** AAAA-MM-DD de hace `dias` días respecto de `ahora` (día de Argentina, UTC-3). */
export function diaDeHace(dias: number, ahora: Date): string {
  return new Date(ahora.getTime() - 3 * 3_600_000 - dias * MS_DIA).toISOString().slice(0, 10)
}

// ─── Agregados anónimos (para el script de lectura) ──────────────────────────

/** Docentes mínimos para mostrar un grupo; con menos, va a «otros» o se suprime. */
export const MINIMO_DE_DOCENTES = 5

/** Percentil con interpolación lineal. `p` entre 0 y 1. Lista vacía: 0. */
export function percentil(valores: readonly number[], p: number): number {
  if (valores.length === 0) return 0
  const o = [...valores].sort((a, b) => a - b)
  const pos = (o.length - 1) * Math.min(1, Math.max(0, p))
  const i = Math.floor(pos)
  const f = pos - i
  return o[i] + (i + 1 < o.length ? (o[i + 1] - o[i]) * f : 0)
}

export interface Percentiles {
  p50: number
  p90: number
  p99: number
}

/**
 * Sin sumas (llamadas, USD totales): son aditivas y dejarían despejar por resta un grupo suprimido
 * (total − los visibles). Sólo cuenta de docentes y percentiles, que no se suman.
 */
export interface EstadisticaDeGrupo {
  /** null: oculto por supresión complementaria (ver `informeAgregado`). */
  docentes: number | null
  /** Por docente y por día (sólo días con consumo). */
  porDia: Percentiles
  /** Por docente y por semana (lunes a domingo). */
  porSemana: Percentiles
}

const pcts = (v: number[]): Percentiles => ({ p50: percentil(v, 0.5), p90: percentil(v, 0.9), p99: percentil(v, 0.99) })

export function estadisticaDeGrupo(filas: readonly FilaDeConsumo[]): EstadisticaDeGrupo {
  const dias = new Map<string, number>()
  const semanas = new Map<string, number>()
  const docentes = new Set<string>()
  for (const f of filas) {
    docentes.add(f.docente)
    const kd = `${f.docente}|${f.dia}`
    dias.set(kd, (dias.get(kd) ?? 0) + f.usd)
    const ks = `${f.docente}|${lunesDe(f.dia)}`
    semanas.set(ks, (semanas.get(ks) ?? 0) + f.usd)
  }
  return { docentes: docentes.size, porDia: pcts([...dias.values()]), porSemana: pcts([...semanas.values()]) }
}

export const OTROS = 'otros'

/**
 * Agrupa por `clave`; los grupos con menos de `minimo` docentes se juntan en
 * «otros»; si «otros» sigue con menos de `minimo`, se suprime (no aparece).
 * Con un solo grupo chico sin nada con qué juntarse, también se suprime.
 */
export function agruparConMinimo(
  filas: readonly FilaDeConsumo[],
  clave: (f: FilaDeConsumo) => string,
  minimo = MINIMO_DE_DOCENTES,
): { grupos: Record<string, EstadisticaDeGrupo>; suprimidos: number } {
  const porClave = new Map<string, FilaDeConsumo[]>()
  for (const f of filas) porClave.set(clave(f), [...(porClave.get(clave(f)) ?? []), f])
  const grupos: Record<string, EstadisticaDeGrupo> = {}
  const chicos: FilaDeConsumo[] = []
  for (const [k, fs] of [...porClave.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (new Set(fs.map((f) => f.docente)).size >= minimo) grupos[k] = estadisticaDeGrupo(fs)
    else chicos.push(...fs)
  }
  let suprimidos = 0
  if (chicos.length > 0) {
    if (new Set(chicos.map((f) => f.docente)).size >= minimo) grupos[OTROS] = estadisticaDeGrupo(chicos)
    else suprimidos = 1
  }
  return { grupos, suprimidos }
}

export interface InformeAgregado {
  ventanaDias: number
  docentesActivos: number | null
  total: EstadisticaDeGrupo | null
  porUso: { grupos: Record<string, EstadisticaDeGrupo>; suprimidos: number }
  porPlan: { grupos: Record<string, EstadisticaDeGrupo>; suprimidos: number }
}

/**
 * Sólo agregados: ningún id sale de acá. Menos de `minimo` docentes en total: no hay total.
 *
 * Supresión complementaria: el plan parte a los docentes (cada uno está en un solo plan), así que si
 * un grupo de plan se suprime, la cantidad total de docentes menos la de los planes visibles lo
 * despejaría. En ese caso tampoco se muestra la cantidad total (ni en `docentesActivos` ni en `total`).
 * Los percentiles no se suman, así que el total puede quedar con ellos.
 */
export function informeAgregado(filas: readonly FilaDeConsumo[], ventanaDias: number, minimo = MINIMO_DE_DOCENTES): InformeAgregado {
  const n = new Set(filas.map((f) => f.docente)).size
  const porPlan = agruparConMinimo(filas, (f) => grupoDePlan(f.plan), minimo)
  const ocultarCantidad = porPlan.suprimidos > 0
  const total = n >= minimo ? estadisticaDeGrupo(filas) : null
  return {
    ventanaDias,
    docentesActivos: n >= minimo && !ocultarCantidad ? n : null,
    total: total && ocultarCantidad ? { ...total, docentes: null } : total,
    porUso: agruparConMinimo(filas, (f) => f.uso, minimo),
    porPlan,
  }
}

// ─── La consulta (única, de sólo lectura) ────────────────────────────────────

/**
 * UNA sentencia SELECT. `$1` = días hacia atrás. Una fila por docente, plan, uso y día
 * (día de Argentina). Sólo docentes reales: sin invitados ni alumnos.
 */
export const CONSULTA_DE_CONSUMO = `
SELECT l.user_id AS docente,
       COALESCE(NULLIF(to_jsonb(u) ->> 'plan_nivel', ''), '0') AS plan,
       l.endpoint AS uso,
       to_char((l.created_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date, 'YYYY-MM-DD') AS dia,
       COALESCE(SUM(l.estimated_cost_usd), 0)::float8 AS usd,
       COUNT(*)::int AS llamadas
FROM ai_usage_log l
JOIN users u ON u.id = l.user_id
WHERE u.role = 'DOCENTE' AND COALESCE(u.is_guest, false) = false
  AND l.created_at > NOW() - make_interval(days => $1::int)
GROUP BY 1, 2, 3, 4
`

/** Sólo pasa un SELECT (o WITH … SELECT), una sola sentencia, sin palabras de escritura. */
export function esSoloLectura(consulta: string): boolean {
  const limpia = consulta.replace(/--[^\n]*/g, ' ').trim().replace(/;\s*$/, '')
  if (limpia.includes(';')) return false
  if (!/^(select|with)\b/i.test(limpia)) return false
  return !/\b(insert|update|delete|drop|alter|create|truncate|grant|revoke|copy|call|do|merge|vacuum|set|reset|lock)\b/i.test(limpia)
}

interface FilaCruda {
  docente: string
  plan: string | null
  uso: string
  dia: string
  usd: number | string
  llamadas: number | string
}

export const aFilasDeConsumo = (filas: readonly FilaCruda[]): FilaDeConsumo[] =>
  filas.map((f) => ({ docente: f.docente, plan: f.plan, uso: f.uso, dia: f.dia, usd: Number(f.usd), llamadas: Number(f.llamadas) }))
