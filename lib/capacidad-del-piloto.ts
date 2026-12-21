/**
 * CX4 · Cuántos alumnos aguanta un día del piloto. Lógica pura: costos medidos + topes del código → escenarios.
 *
 * Los topes se IMPORTAN del código (no se copian): el pozo de invitados (`ai-usage.ts`), el tope por invitado
 * (`AI_LIMITS.autodidacta.guest`, el cubo de la práctica del portal, BV5) y el tope de altas por IP
 * (`reglaDeTope` de `/api/i/<slug>/entrar`, C6). El pozo de producción es una variable de Vercel
 * (`AI_GUEST_DAILY_BUDGET_USD`): va como parámetro.
 *
 * No cambia ningún tope: los decide Mauro (C188).
 */
import { AI_LIMITS } from '@/lib/ai-rate-limit'
import { DEFAULT_DAILY_BUDGET_USD, DEFAULT_GUEST_DAILY_BUDGET_USD } from '@/lib/ai-usage'
import { reglaDeTope } from '@/lib/tope-de-escrituras'
import { esSoloLectura } from '@/lib/topes-por-plan'

export { esSoloLectura }

/** Endpoint de `ai_usage_log` de la práctica de un invitado del portal (bucket `autodidacta`). */
export const ENDPOINT_DE_GENERACION = 'autodidacta'
/** Endpoint de las generaciones de cuestionarios: también pasan por el verificador, así que cuentan para la razón. */
export const ENDPOINT_DE_CUESTIONARIOS = 'quiz_generation'
/** Endpoint del verificador de claves (AS0): no es un bucket, pero cuesta y va con cada generación. */
export const ENDPOINT_DEL_VERIFICADOR = 'verificar_pregunta'

export interface Percentiles { mediana: number; p90: number }

export interface CostosPorUso {
  /** USD de una llamada de generación. */
  generacion: Percentiles
  /** USD de una llamada del verificador. */
  verificador: Percentiles
  /** Llamadas del verificador por cada generación (medido: llamadas del verificador / llamadas de generación de `autodidacta` y `quiz_generation`, que son las que se verifican). */
  verificacionesPorGeneracion: number
}

export interface TopesDelPortal {
  /** Pozo diario de invitados (D1). */
  pozoInvitadosUsd: number
  /** Pozo diario de todo el proyecto: los invitados también suman acá. */
  pozoGlobalUsd: number
  porInvitadoPorDia: number
  porInvitadoPorHora: number
  altasPorHoraPorIp: number
}

export interface DefinicionDeEscenario {
  nombre: string
  invitados: number
  /** Generaciones que intenta cada invitado en el día. */
  generacionesPorInvitado: number
  /** En cuántas horas se reparte ese uso (ritmo parejo). Todos entran en la primera hora. */
  horasDeClase: number
  /** Hora del día en que empieza (0 a 24). */
  horaDeInicio: number
}

export type Corte = 'ninguno' | 'ip' | 'por-invitado-hora' | 'pozo' | 'por-invitado-dia'

export interface Escenario {
  nombre: string
  invitados: number
  generacionesPorInvitado: number
  horasDeClase: number
  horaDeInicio: number
  costoPorGeneracion: Percentiles
  /** Generaciones que cada invitado llega a hacer (tope por día aplicado). */
  generacionesQueHace: number
  gastoDelDiaUsd: Percentiles
  invitadosQueAlcanzaElPozo: Percentiles
  alcanzaElPozo: { mediana: boolean; p90: boolean }
  alcanzaElGlobal: { mediana: boolean; p90: boolean }
  /** Hora del día en que se agota el pozo de invitados, o null si no se agota. */
  horaDeCorte: { mediana: number | null; p90: number | null }
  cortaLaIp: boolean
  invitadosQueQuedanAfuera: number
  /** Qué tope corta primero, con los costos medianos. */
  cortaPrimero: Corte
  /** Generaciones que le quedan a cada invitado de su cupo del día. */
  generacionesQueLeQuedan: number
}

const redondear = (n: number) => Math.round(n * 1e9) / 1e9

function costoPorGeneracion(costos: CostosPorUso): Percentiles {
  return {
    mediana: redondear(costos.generacion.mediana + costos.verificacionesPorGeneracion * costos.verificador.mediana),
    p90: redondear(costos.generacion.p90 + costos.verificacionesPorGeneracion * costos.verificador.p90),
  }
}

export function escenarios(costos: CostosPorUso, topes: TopesDelPortal, definiciones: DefinicionDeEscenario[]): Escenario[] {
  const costo = costoPorGeneracion(costos)
  return definiciones.map((d) => {
    const hace = Math.min(d.generacionesPorInvitado, topes.porInvitadoPorDia)
    const gasto = { mediana: redondear(d.invitados * hace * costo.mediana), p90: redondear(d.invitados * hace * costo.p90) }
    const alcanza = (usd: number, tope: number) => usd >= tope
    const alcanzaElPozo = { mediana: alcanza(gasto.mediana, topes.pozoInvitadosUsd), p90: alcanza(gasto.p90, topes.pozoInvitadosUsd) }
    const alcanzaElGlobal = { mediana: alcanza(gasto.mediana, topes.pozoGlobalUsd), p90: alcanza(gasto.p90, topes.pozoGlobalUsd) }
    const horasHastaElPozo = (usd: number) => (usd >= topes.pozoInvitadosUsd ? (d.horasDeClase * topes.pozoInvitadosUsd) / usd : null)
    const hMediana = horasHastaElPozo(gasto.mediana)
    const hP90 = horasHastaElPozo(gasto.p90)
    const cortaLaIp = d.invitados > topes.altasPorHoraPorIp

    // Cuándo corta cada tope (horas desde que empieza la clase), con el costo mediano. El primero en cortar gana.
    const ritmo = d.generacionesPorInvitado / d.horasDeClase
    const candidatos: [Corte, number][] = []
    if (cortaLaIp) candidatos.push(['ip', 0])
    if (ritmo > topes.porInvitadoPorHora) candidatos.push(['por-invitado-hora', topes.porInvitadoPorHora / ritmo])
    if (hMediana !== null) candidatos.push(['pozo', hMediana])
    if (d.generacionesPorInvitado > topes.porInvitadoPorDia) candidatos.push(['por-invitado-dia', topes.porInvitadoPorDia / ritmo])
    const primero = candidatos.reduce<[Corte, number] | null>((mejor, c) => (mejor === null || c[1] < mejor[1] ? c : mejor), null)

    return {
      nombre: d.nombre,
      invitados: d.invitados,
      generacionesPorInvitado: d.generacionesPorInvitado,
      horasDeClase: d.horasDeClase,
      horaDeInicio: d.horaDeInicio,
      costoPorGeneracion: costo,
      generacionesQueHace: hace,
      gastoDelDiaUsd: gasto,
      invitadosQueAlcanzaElPozo: {
        mediana: Math.floor(topes.pozoInvitadosUsd / (hace * costo.mediana) + 1e-9),
        p90: Math.floor(topes.pozoInvitadosUsd / (hace * costo.p90) + 1e-9),
      },
      alcanzaElPozo,
      alcanzaElGlobal,
      horaDeCorte: { mediana: hMediana === null ? null : d.horaDeInicio + hMediana, p90: hP90 === null ? null : d.horaDeInicio + hP90 },
      cortaLaIp,
      invitadosQueQuedanAfuera: Math.max(0, d.invitados - topes.altasPorHoraPorIp),
      cortaPrimero: primero ? primero[0] : 'ninguno',
      generacionesQueLeQuedan: Math.max(0, topes.porInvitadoPorDia - d.generacionesPorInvitado),
    }
  })
}

/** Los topes tal como están en el código. `pozoInvitadosUsd` es el de Vercel (prod: 6); sin él, el del código. */
export function topesDelCodigo(pozoInvitadosUsd: number = DEFAULT_GUEST_DAILY_BUDGET_USD): TopesDelPortal {
  const ip = reglaDeTope('POST', '/api/i/x/entrar', false)
  if (!ip) throw new Error('No encuentro la regla de altas por IP del portal.')
  return {
    pozoInvitadosUsd,
    pozoGlobalUsd: DEFAULT_DAILY_BUDGET_USD,
    porInvitadoPorDia: AI_LIMITS.autodidacta.guest.perDay,
    porInvitadoPorHora: AI_LIMITS.autodidacta.guest.perHour,
    altasPorHoraPorIp: ip.max,
  }
}

/** Los tres escenarios del documento. Cada práctica es una generación (con su verificación). */
export function escenariosDelPiloto(costos: CostosPorUso, topes: TopesDelPortal): Escenario[] {
  return escenarios(costos, topes, [
    { nombre: 'Un curso de 30, una práctica cada uno', invitados: 30, generacionesPorInvitado: 1, horasDeClase: 2, horaDeInicio: 8 },
    { nombre: 'Tres cursos de 30 en la misma mañana, detrás de una IP', invitados: 90, generacionesPorInvitado: 2, horasDeClase: 4, horaDeInicio: 8 },
    { nombre: 'El peor caso: los 90 agotan sus 8 generaciones', invitados: 90, generacionesPorInvitado: topes.porInvitadoPorDia, horasDeClase: 4, horaDeInicio: 8 },
  ])
}

export interface FilaDeCosto {
  endpoint: string
  model: string
  llamadas: number
  mediana: number
  p90: number
  total: number
}

/** De las filas agregadas de `ai_usage_log` a los costos por uso. Con varios modelos toma el más usado de cada endpoint. */
export function costosDeFilas(filas: FilaDeCosto[]): CostosPorUso | null {
  const masUsada = (endpoint: string) =>
    filas.filter((f) => f.endpoint === endpoint).reduce<FilaDeCosto | null>((m, f) => (m === null || f.llamadas > m.llamadas ? f : m), null)
  const gen = masUsada(ENDPOINT_DE_GENERACION)
  if (!gen || gen.llamadas === 0) return null
  const ver = masUsada(ENDPOINT_DEL_VERIFICADOR)
  const generaciones = filas.filter((f) => f.endpoint === ENDPOINT_DE_GENERACION || f.endpoint === ENDPOINT_DE_CUESTIONARIOS).reduce((s, f) => s + f.llamadas, 0)
  const verificaciones = filas.filter((f) => f.endpoint === ENDPOINT_DEL_VERIFICADOR).reduce((s, f) => s + f.llamadas, 0)
  return {
    generacion: { mediana: gen.mediana, p90: gen.p90 },
    verificador: ver ? { mediana: ver.mediana, p90: ver.p90 } : { mediana: 0, p90: 0 },
    verificacionesPorGeneracion: ver ? verificaciones / generaciones : 0,
  }
}

/**
 * UNA sentencia SELECT. `$1` = días hacia atrás. Agregados por endpoint y modelo: ni ids de personas, ni
 * nombres, ni mails, ni contenido de pedidos.
 */
export const CONSULTA_DE_COSTOS = `
SELECT endpoint,
       model,
       COUNT(*)::int AS llamadas,
       COALESCE(percentile_cont(0.5) WITHIN GROUP (ORDER BY estimated_cost_usd), 0)::float8 AS mediana,
       COALESCE(percentile_cont(0.9) WITHIN GROUP (ORDER BY estimated_cost_usd), 0)::float8 AS p90,
       COALESCE(SUM(estimated_cost_usd), 0)::float8 AS total
FROM ai_usage_log
WHERE created_at > NOW() - make_interval(days => $1::int)
  AND estimated_cost_usd IS NOT NULL
GROUP BY endpoint, model
ORDER BY endpoint, model
`

/** Para comprobar que el script no escribió: cuenta de filas. */
export const CONSULTA_DE_CUENTA = `SELECT COUNT(*)::int AS filas FROM ai_usage_log`
