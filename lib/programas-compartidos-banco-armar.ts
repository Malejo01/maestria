/**
 * L11-1 · El banco del programa como fuente al armar una tarea (C327–C333). Puro: lo importan el servidor y el cliente.
 */
import { bancoDelProgramaPrendido } from '@/lib/programas-compartidos-banco'
import type { GeneratedQuestion } from '@/lib/quiz-generation'
import type { QuestionType } from '@/lib/types'

/** «Mezcla», «Solo del banco, sin IA» y «Con IA». */
export type FuenteDeArmar = 'mezcla' | 'solo' | 'ia'

export const FUENTE_POR_DEFECTO: FuenteDeArmar = 'mezcla'

/** La segunda llave: el banco en Armar pide además `MAESTRIA_BANCO_DEL_PROGRAMA=1`. */
export const VARIABLE_DEL_BANCO_EN_ARMAR = 'MAESTRIA_BANCO_EN_ARMAR'

export function bancoEnArmarPrendido(env: Record<string, string | undefined> = process.env): boolean {
  return bancoDelProgramaPrendido(env) && env[VARIABLE_DEL_BANCO_EN_ARMAR] === '1'
}

export interface PedidoDeReparto {
  fuente: FuenteDeArmar
  /** El total de preguntas que quiere en la tarea, contando las elegidas a mano. */
  cantidad: number
  manuales: number
  /** Cuántas puede dar el banco (`cuantas` de la respuesta). */
  disponibles: number
  /** El mínimo de preguntas para poder armar la tarea. */
  minimo: number
}

export interface RepartoDeArmar {
  /** Cuántas se toman del banco. */
  delPrograma: number
  /** Cuántas se le piden a la IA. */
  ia: number
  /** No hace falta ninguna llamada a la IA. */
  sinIA: boolean
  /** Se completa la cantidad pedida. Solo es `false` en «Solo del banco» cuando el banco no llega. */
  alcanza: boolean
  /** Con las manuales, las del banco y las de la IA se llega al mínimo. */
  llegaAlMinimo: boolean
}

const entero = (n: number) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0)

export function repartoDeArmar(pedido: PedidoDeReparto): RepartoDeArmar {
  const manuales = entero(pedido.manuales)
  const resto = Math.max(0, entero(pedido.cantidad) - manuales)
  const delPrograma = pedido.fuente === 'ia' ? 0 : Math.min(resto, entero(pedido.disponibles))
  const ia = pedido.fuente === 'solo' ? 0 : resto - delPrograma
  return {
    delPrograma,
    ia,
    sinIA: ia === 0,
    alcanza: delPrograma + ia === resto,
    llegaAlMinimo: manuales + delPrograma + ia >= entero(pedido.minimo),
  }
}

/** La ruta que solo lee. */
export const RUTA_DEL_BANCO_EN_ARMAR = '/api/teacher/banco-del-programa'

/** Topes del pedido: la ruta rechaza con 400 lo que los pase. */
export const MAXIMO_DE_PREGUNTAS_DEL_PEDIDO = 50
export const MAXIMO_DE_PREVIAS_DEL_PEDIDO = 50

/** El cuerpo del `POST`. */
export interface PedidoDelBancoEnArmar {
  materiaId: number
  /** Los temas tildados. El servidor los resuelve contra las unidades de la materia (por `id`). */
  temas: { id: string; name: string }[]
  /** Vacío: la mezcla por defecto de la materia. */
  tipos: QuestionType[]
  cantidad: number
  /** Las elegidas a mano, para no repetirlas. */
  previas: { question: string }[]
}

/** La respuesta 200. Los `id` de las preguntas vienen como `q1…qN`: quien las junte con otras los renumera. */
export type RespuestaDelBancoEnArmar =
  | { disponible: false }
  /** `usadas`: no llegó a lo pedido y, sin las de sus tareas, habría más. */
  | { disponible: true; preguntas: GeneratedQuestion[]; cuantas: number; usadas?: true }

/** ux71 · Sin llegar al mínimo, el botón (apagado) no nombra una cantidad: no hay tarea de esas. */
export const cuantasNombraElBoton = (reparto: { llegaAlMinimo: boolean }, cuantas: number): number => (reparto.llegaAlMinimo ? cuantas : 0)
