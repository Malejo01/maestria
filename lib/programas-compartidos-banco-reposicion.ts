import { estimarCostoDelBanco, PREGUNTAS_POR_GENERACION, type CostosDelBanco } from '@/lib/programas-compartidos-banco'

/**
 * L12.4 · Reposición del banco del programa: qué temas reponer y cuántas preguntas pedir. Pura: no lee la base, no llama a la IA
 * ni mira el entorno (todo entra por parámetro). Todavía no la llama nadie. Diseño en docs/diseno/reposicion-banco-programa.md.
 */

export interface ReglasDeReposicion {
  /** A una alumna le faltan preguntas en un tema si le quedan menos de K activas sin servir. */
  k: number
  /** Se repone si la proporción de alumnas a las que les faltan llega a esta (0 < p <= 1). */
  proporcion: number
  /** Cuántas preguntas se piden por tema. */
  preguntasPorTema: number
  /** Con tantas activas, el tema no crece más. */
  maximoDeActivasPorTema: number
  /** No se repone el mismo tema dos veces dentro de estas horas. */
  enfriamientoHoras: number
}

export const REGLAS_DE_REPOSICION: ReglasDeReposicion = {
  k: 5,
  proporcion: 0.6,
  preguntasPorTema: PREGUNTAS_POR_GENERACION,
  maximoDeActivasPorTema: 60,
  enfriamientoHoras: 24,
}

export interface TopesDeReposicion {
  usdPorCorrida: number
  usdPorDia: number
  preguntasPorCorrida: number
  preguntasPorDia: number
}

export const TOPES_DE_REPOSICION: TopesDeReposicion = {
  usdPorCorrida: 0.25,
  usdPorDia: 0.5,
  preguntasPorCorrida: 30,
  preguntasPorDia: 60,
}

export const VARIABLE_DE_REPOSICION = 'MAESTRIA_BANCO_REPOSICION'

export const VARIABLES_DE_TOPES_DE_REPOSICION: Record<keyof TopesDeReposicion, string> = {
  usdPorCorrida: 'MAESTRIA_BANCO_REPOSICION_TOPE_USD_CORRIDA',
  usdPorDia: 'MAESTRIA_BANCO_REPOSICION_TOPE_USD_DIA',
  preguntasPorCorrida: 'MAESTRIA_BANCO_REPOSICION_TOPE_PREGUNTAS_CORRIDA',
  preguntasPorDia: 'MAESTRIA_BANCO_REPOSICION_TOPE_PREGUNTAS_DIA',
}

type Entorno = Record<string, string | undefined>

/** Los topes: el de la variable, o el de por defecto si no está. `null` si alguna está mal escrita (no se adivina un tope). */
export function topesDeReposicion(env: Entorno): TopesDeReposicion | null {
  const topes = { ...TOPES_DE_REPOSICION }
  for (const clave of Object.keys(topes) as (keyof TopesDeReposicion)[]) {
    const crudo = env[VARIABLES_DE_TOPES_DE_REPOSICION[clave]]
    if (crudo === undefined) continue
    const forma = clave.startsWith('usd') ? /^\d+(\.\d+)?$/ : /^\d+$/
    if (!forma.test(crudo) || !(Number(crudo) > 0)) return null
    topes[clave] = Number(crudo)
  }
  return topes
}

/** La llave: apagada salvo `MAESTRIA_BANCO_REPOSICION=1` y con los topes bien escritos. */
export function reposicionActiva(env: Entorno): boolean {
  return env[VARIABLE_DE_REPOSICION] === '1' && topesDeReposicion(env) !== null
}

export interface TemaParaReponer {
  programaId: number
  temaClave: string
  temaNombre: string
  /** Preguntas activas del tema en el banco. */
  activas: number
  /** Por cada alumna activa en la ventana, cuántas de esas activas ya le salieron. La que no figura cuenta como 0. */
  servidasPorAlumna: readonly number[]
  /** Alumnas que practicaron el tema en la ventana. */
  alumnasActivas: number
  /** Cuándo se intentó reponer por última vez (ms), o `null` si nunca. */
  ultimaReposicionEl: number | null
}

export type MotivoDeReposicion =
  | 'reponer'
  | 'sin-alumnas'
  | 'sin-banco'
  | 'alcanza'
  | 'tema-lleno'
  | 'enfriamiento'
  | 'sin-costo'
  | 'tope-preguntas-corrida'
  | 'tope-preguntas-dia'
  | 'tope-usd-corrida'
  | 'tope-usd-dia'

export interface DecisionDeTema {
  programaId: number
  temaClave: string
  temaNombre: string
  motivo: MotivoDeReposicion
  activas: number
  alumnasActivas: number
  alumnasSinNuevas: number
  /** 0 salvo que el motivo sea `reponer`. */
  pedir: number
  /** USD estimados (p90) de ese pedido. */
  estimadoUsd: number
}

export interface PedidoDeReposicion {
  temas: readonly TemaParaReponer[]
  costos: CostosDelBanco
  /** Ahora, en ms. */
  ahora: number
  topes: TopesDeReposicion
  /** Lo que la reposición ya gastó y pidió en el día (todos los programas). */
  gastadoHoyUsd: number
  preguntasHoy: number
  reglas?: Partial<ReglasDeReposicion>
}

export interface PlanDeReposicion {
  /** Lo que hay que reponer, en orden de prioridad. */
  pedidos: DecisionDeTema[]
  /** Lo que lo necesitaba y quedó afuera (tope o costo desconocido), en el mismo orden. */
  afuera: DecisionDeTema[]
  /** Todos los temas con su motivo, para el admin. */
  decisiones: DecisionDeTema[]
  preguntas: number
  estimadoUsd: number
}

/** Margen de redondeo de las sumas en USD. */
const EPSILON = 1e-9

export function decidirReposicion(pedido: PedidoDeReposicion): PlanDeReposicion {
  const reglas = { ...REGLAS_DE_REPOSICION, ...pedido.reglas }
  if (!(reglas.proporcion > 0 && reglas.proporcion <= 1)) reglas.proporcion = REGLAS_DE_REPOSICION.proporcion
  const { topes, ahora } = pedido

  const evaluados = pedido.temas.map((t) => {
    const alumnas = Math.max(t.alumnasActivas, t.servidasPorAlumna.length)
    const sinServirNada = alumnas - t.servidasPorAlumna.length
    const sinNuevas =
      t.servidasPorAlumna.filter((s) => Math.max(0, t.activas - s) < reglas.k).length + (t.activas < reglas.k ? sinServirNada : 0)

    let motivo: MotivoDeReposicion = 'reponer'
    if (alumnas <= 0) motivo = 'sin-alumnas'
    else if (t.activas <= 0) motivo = 'sin-banco'
    else if (sinNuevas / alumnas < reglas.proporcion - EPSILON) motivo = 'alcanza'
    else if (t.activas >= reglas.maximoDeActivasPorTema) motivo = 'tema-lleno'
    // `!(… >= …)`: una fecha ilegible (NaN) enfría en vez de dejar pasar.
    else if (t.ultimaReposicionEl !== null && !(ahora - t.ultimaReposicionEl >= reglas.enfriamientoHoras * 3_600_000)) motivo = 'enfriamiento'

    const decision: DecisionDeTema = {
      programaId: t.programaId,
      temaClave: t.temaClave,
      temaNombre: t.temaNombre,
      motivo,
      activas: t.activas,
      alumnasActivas: alumnas,
      alumnasSinNuevas: sinNuevas,
      pedir: 0,
      estimadoUsd: 0,
    }
    return decision
  })

  const enOrden = evaluados
    .filter((d) => d.motivo === 'reponer')
    .sort(
      (a, b) =>
        b.alumnasSinNuevas - a.alumnasSinNuevas ||
        b.alumnasSinNuevas / b.alumnasActivas - a.alumnasSinNuevas / a.alumnasActivas ||
        a.activas - b.activas ||
        a.programaId - b.programaId ||
        a.temaClave.localeCompare(b.temaClave),
    )

  const pedidos: DecisionDeTema[] = []
  const afuera: DecisionDeTema[] = []
  let preguntas = 0
  let estimadoUsd = 0
  for (const d of enOrden) {
    const deseadas = Math.min(reglas.preguntasPorTema, reglas.maximoDeActivasPorTema - d.activas)
    const quedanDia = topes.preguntasPorDia - pedido.preguntasHoy - preguntas
    const quedanCorrida = topes.preguntasPorCorrida - preguntas
    const pedir = Math.min(deseadas, quedanDia, quedanCorrida)
    // Un recorte que no llega a K no saca a nadie del apuro: no se gasta en él.
    const minimo = Math.min(deseadas, reglas.k)
    const costo = estimarCostoDelBanco({ temas: 1, porTema: deseadas, costos: pedido.costos }).p90Usd

    // Las comparaciones van negadas para que un número ilegible (NaN) cierre en vez de abrir.
    let motivo: MotivoDeReposicion = 'reponer'
    if (!(costo > 0)) motivo = 'sin-costo'
    else if (!(quedanDia >= minimo)) motivo = 'tope-preguntas-dia'
    else if (!(quedanCorrida >= minimo)) motivo = 'tope-preguntas-corrida'
    else if (!(pedido.gastadoHoyUsd + estimadoUsd + costo <= topes.usdPorDia + EPSILON)) motivo = 'tope-usd-dia'
    else if (!(estimadoUsd + costo <= topes.usdPorCorrida + EPSILON)) motivo = 'tope-usd-corrida'

    d.motivo = motivo
    if (motivo !== 'reponer') {
      afuera.push(d)
      continue
    }
    d.pedir = pedir
    d.estimadoUsd = costo
    preguntas += pedir
    estimadoUsd += costo
    pedidos.push(d)
  }

  const resto = evaluados.filter((d) => !enOrden.includes(d))
  return { pedidos, afuera, decisiones: [...enOrden, ...resto], preguntas, estimadoUsd }
}
