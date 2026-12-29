/**
 * Tanda AM · AM1 — La generación «a la vista», sin React.
 *
 * Reduce los eventos del stream (lib/stream-generacion.ts) a un estado que la
 * pantalla de revisión (AM5) pinta tal cual, arma el pedido de «Completar las
 * que faltan» y lee el cuerpo de la respuesta. El hook
 * (hooks/use-generar-en-vivo.ts) es una cáscara fina sobre esto.
 *
 * Todo es puro: sirve en el cliente y en los tests.
 */
import type { Question } from '@/lib/types'
import { contenidoParaComparar } from '@/lib/question-dedup'
import { crearLectorDeEventos, idDePregunta, type EventoDeGeneracion } from '@/lib/stream-generacion'

export type EstadoGeneracion = 'inactivo' | 'generando' | 'listo' | 'cortado' | 'error'

export interface PreguntaEnVivo {
  id: string
  indice: number
  pregunta: Question
  /** AS0: el verificador de claves no alcanzó a mirarla. Ausente = verificada (o de un tipo que no se verifica). */
  sinVerificar?: boolean
}

export interface EstadoEnVivo {
  estado: EstadoGeneracion
  /** Las pedidas. */
  total: number
  /** Ordenadas por `indice`; las que faltan no están. */
  preguntas: PreguntaEnVivo[]
  avisos: string[]
  error: string | null
  /** BA3 · El código del error si el servidor lo dio (`ia_no_disponible`: fallaron los dos proveedores de IA). */
  codigo: string | null
  /** L47 (C588): lo que escribió el servidor sobre el fallo. `null`: falla de red. */
  mensajeDelServidor: string | null
  /** L47 (C588): con 429, desde cuándo (ms) se puede volver a pedir. */
  reintentarDesde: number | null
  /** El cuerpo de un 402 (plan), tal cual. */
  bloqueo: unknown | null
  /**
   * Interno: los lugares libres que ocupan las preguntas de un «completar».
   * El servidor numera 0…k-1 en ese pedido; acá se llevan a los huecos.
   */
  huecos: number[] | null
}

export const ESTADO_INICIAL: EstadoEnVivo = {
  estado: 'inactivo',
  total: 0,
  preguntas: [],
  avisos: [],
  error: null,
  codigo: null,
  mensajeDelServidor: null,
  reintentarDesde: null,
  bloqueo: null,
  huecos: null,
}

/** Lo que se le dice a quien generaba cuando el servidor no da otra explicación. */
export const ERROR_GENERICO_EN_VIVO = 'No pudimos armar el cuestionario. Probá de nuevo en unos instantes.'

export type AccionEnVivo =
  | { tipo: 'empezar'; total: number }
  | { tipo: 'completar'; huecos: number[] }
  | { tipo: 'evento'; evento: EventoDeGeneracion }
  | { tipo: 'cortado' }
  | { tipo: 'fallo'; mensaje: string; bloqueo?: unknown; codigo?: string; delServidor?: boolean; reintentarDesde?: number }
  | { tipo: 'reemplazar'; id: string; pregunta: Question; /** LS3: la pregunta rehecha que el verificador no alcanzó a mirar. */ sinVerificar?: boolean }
  | { tipo: 'quitar'; id: string }
  | { tipo: 'agregar'; id: string; pregunta: Question }

const porIndice = (a: PreguntaEnVivo, b: PreguntaEnVivo) => a.indice - b.indice

/** Los lugares (0…total-1) que todavía no tienen pregunta, de a `cuantos`. */
export function huecosLibres(estado: Pick<EstadoEnVivo, 'total' | 'preguntas'>, cuantos: number): number[] {
  const usados = new Set(estado.preguntas.map((p) => p.indice))
  const libres: number[] = []
  for (let i = 0; libres.length < cuantos; i++) {
    if (!usados.has(i)) libres.push(i)
  }
  return libres
}

export function faltantes(estado: Pick<EstadoEnVivo, 'total' | 'preguntas'>): number {
  return Math.max(0, estado.total - estado.preguntas.length)
}

export function reducir(estado: EstadoEnVivo, accion: AccionEnVivo): EstadoEnVivo {
  switch (accion.tipo) {
    case 'empezar':
      return { ...ESTADO_INICIAL, estado: 'generando', total: accion.total }
    case 'completar':
      return { ...estado, estado: 'generando', error: null, codigo: null, mensajeDelServidor: null, reintentarDesde: null, bloqueo: null, huecos: accion.huecos }
    case 'cortado':
      return estado.estado === 'generando' ? { ...estado, estado: 'cortado' } : estado
    case 'fallo':
      return { ...estado, estado: 'error', error: accion.mensaje, codigo: accion.codigo ?? null, mensajeDelServidor: accion.delServidor ? accion.mensaje : null, reintentarDesde: accion.reintentarDesde ?? null, bloqueo: accion.bloqueo ?? null }
    case 'reemplazar':
      return {
        ...estado,
        // AS0b: editada, la marca «sin verificar» se va (la docente ya la miró); rehecha, trae la suya (LS3).
        preguntas: estado.preguntas.map((p) => (p.id === accion.id ? { id: p.id, indice: p.indice, pregunta: accion.pregunta, ...(accion.sinVerificar ? { sinVerificar: true } : {}) } : p)),
      }
    case 'quitar': {
      if (!estado.preguntas.some((p) => p.id === accion.id)) return estado
      return {
        ...estado,
        total: Math.max(0, estado.total - 1),
        preguntas: estado.preguntas.filter((p) => p.id !== accion.id),
      }
    }
    case 'agregar': {
      const siguiente = estado.preguntas.reduce((max, p) => Math.max(max, p.indice + 1), 0)
      return {
        ...estado,
        total: estado.total + 1,
        preguntas: [...estado.preguntas, { id: accion.id, indice: siguiente, pregunta: accion.pregunta }].sort(porIndice),
      }
    }
    case 'evento':
      return reducirEvento(estado, accion.evento)
  }
}

function reducirEvento(estado: EstadoEnVivo, evento: EventoDeGeneracion): EstadoEnVivo {
  switch (evento.tipo) {
    case 'inicio':
      // El total lo fija quien pide (con «completar», el servidor sólo cuenta lo que se le pidió).
      return estado.total > 0 ? estado : { ...estado, total: evento.total }
    case 'pregunta': {
      if (estado.preguntas.some((p) => p.id === evento.id)) return estado
      let indice = evento.indice
      const huecos = estado.huecos
      if (huecos) {
        const hueco = huecos[evento.indice]
        indice = hueco ?? estado.preguntas.reduce((max, p) => Math.max(max, p.indice + 1), 0)
      }
      // Un índice ya ocupado (no debería pasar) no pisa a la que estaba: va al final.
      if (estado.preguntas.some((p) => p.indice === indice)) {
        indice = estado.preguntas.reduce((max, p) => Math.max(max, p.indice + 1), 0)
      }
      return {
        ...estado,
        huecos,
        total: huecos ? estado.total : Math.max(estado.total, indice + 1),
        // EQB15.1c · «Pedir las que faltan» vuelve a numerar desde q1: la pregunta toma el id del evento (único) para no repetir
        // el de una que ya estaba (las aprobaciones y la corrección por `questionId` dependen de que no se repita).
        preguntas: [...estado.preguntas, { id: evento.id, indice, pregunta: huecos ? { ...evento.pregunta, id: evento.id } : evento.pregunta, ...(evento.sinVerificar ? { sinVerificar: true } : {}) }].sort(porIndice),
      }
    }
    case 'aviso':
      return estado.avisos.includes(evento.mensaje) ? estado : { ...estado, avisos: [...estado.avisos, evento.mensaje] }
    case 'fin':
      return { ...estado, estado: 'listo', huecos: null }
    case 'error':
      return { ...estado, estado: 'error', error: evento.mensaje || ERROR_GENERICO_EN_VIVO, codigo: evento.codigo ?? null, mensajeDelServidor: evento.mensaje || ERROR_GENERICO_EN_VIVO, reintentarDesde: null, huecos: null }
  }
}

/**
 * El cuerpo de «Completar las que faltan»: el mismo pedido, por las que faltan,
 * y con lo que ya llegó como `previousQuestions` para que el servidor no lo repita.
 */
export function cuerpoParaCompletar(cuerpo: Record<string, unknown>, estado: Pick<EstadoEnVivo, 'total' | 'preguntas'>): Record<string, unknown> {
  const anteriores = Array.isArray(cuerpo.previousQuestions) ? (cuerpo.previousQuestions as unknown[]) : []
  const llegadas = estado.preguntas.map((p) => ({ question: contenidoParaComparar(p.pregunta as never) }))
  return {
    ...cuerpo,
    questionCount: faltantes(estado),
    previousQuestions: [...anteriores, ...llegadas],
    // Los tipos a garantizar eran para el cuestionario entero: lo que falta no los exige.
    tiposAGarantizar: [],
  }
}

/** Cuántas preguntas pide un cuerpo (el servidor usa 10 si no es un entero válido). */
export function totalPedido(cuerpo: Record<string, unknown>): number {
  const n = Number(cuerpo.questionCount)
  return Number.isInteger(n) && n >= 1 ? n : 10
}

/**
 * Lee el cuerpo de la respuesta de a pedazos y le pasa cada evento a `alEvento`.
 * Devuelve si el stream cerró con `fin` o `error` (o sea, si terminó de verdad).
 */
export async function leerStream(
  cuerpo: ReadableStream<Uint8Array>,
  alEvento: (evento: EventoDeGeneracion) => void,
): Promise<{ terminado: boolean }> {
  const lector = crearLectorDeEventos()
  const decodificador = new TextDecoder()
  const lectorDeCuerpo = cuerpo.getReader()
  let terminado = false
  const entregar = (eventos: EventoDeGeneracion[]) => {
    for (const evento of eventos) {
      if (evento.tipo === 'fin' || evento.tipo === 'error') terminado = true
      alEvento(evento)
    }
  }
  try {
    for (;;) {
      const { done, value } = await lectorDeCuerpo.read()
      if (done) break
      entregar(lector.empujar(decodificador.decode(value, { stream: true })))
    }
    entregar(lector.empujar(decodificador.decode()))
    entregar(lector.cerrar())
  } finally {
    lectorDeCuerpo.releaseLock?.()
  }
  return { terminado }
}

/** Una respuesta JSON de siempre (`{ questions }`), contada como si hubiera llegado en stream. */
export function eventosDeRespuestaJson(
  cuerpo: { questions?: unknown; avisosDeTipos?: unknown },
  azar?: () => string,
): EventoDeGeneracion[] {
  const preguntas = Array.isArray(cuerpo.questions) ? (cuerpo.questions as Question[]) : []
  return [
    { tipo: 'inicio', total: preguntas.length },
    ...preguntas.map((pregunta, indice): EventoDeGeneracion => ({ tipo: 'pregunta', id: idDePregunta(azar), indice, pregunta })),
    { tipo: 'fin', recibidas: preguntas.length, faltan: 0 },
  ]
}

/**
 * Cuántas preguntas lleva cada lote: de 3 a 4, parejas. Con 4 o menos, un solo
 * lote. 10 → 4/3/3, 15 → 4/4/4/3.
 */
export function repartirEnLotes(total: number): number[] {
  const n = Math.max(0, Math.floor(total))
  if (n === 0) return []
  if (n <= 4) return [n]
  const lotes = Math.ceil(n / 4)
  const base = Math.floor(n / lotes)
  const resto = n % lotes
  return Array.from({ length: lotes }, (_, i) => base + (i < resto ? 1 : 0))
}

/**
 * Cobertura de temas entre lotes. Con tantos temas como lotes (o más), cada
 * lote se queda con los suyos, repartidos de a uno; con menos temas que lotes,
 * todos los lotes ven todos los temas pero cada uno se enfoca en uno distinto.
 */
export function repartirTemas<T>(temas: readonly T[], lotes: number): { temas: T[]; enfoque?: T }[] {
  if (lotes <= 0) return []
  if (temas.length === 0 || lotes === 1) return Array.from({ length: lotes }, () => ({ temas: [...temas] }))
  if (temas.length >= lotes) {
    return Array.from({ length: lotes }, (_, j) => ({ temas: temas.filter((_, i) => i % lotes === j) }))
  }
  return Array.from({ length: lotes }, (_, j) => ({ temas: [...temas], enfoque: temas[j % temas.length] }))
}
