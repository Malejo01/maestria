import type { QuestionType } from '@/lib/types'

export interface ResultadoDeToque {
  siguiente: QuestionType[]
  /** El primer toque cambió el tipo de defecto por otro (para anunciarlo). */
  reemplazo: boolean
}

/** ¿La selección es exactamente la de defecto, sin importar el orden? */
export function esSoloLaDeDefecto(valor: readonly QuestionType[], porDefecto: readonly QuestionType[]): boolean {
  return valor.length === porDefecto.length && porDefecto.every((t) => valor.includes(t))
}

/**
 * BO4 · Qué pasa al tocar un tipo en el selector de la docente.
 * Con `intacto` (la selección es solo la de defecto y nadie la tocó), tocar otro tipo
 * lo reemplaza. Después, suma y quita; nunca queda vacío, salvo con `permiteVacio` (BW2: la pantalla avisa por qué no deja generar).
 */
export function alternarTipo(valor: readonly QuestionType[], tipo: QuestionType, intacto: boolean, permiteVacio = false): ResultadoDeToque {
  if (intacto && !valor.includes(tipo)) return { siguiente: [tipo], reemplazo: true }
  if (valor.includes(tipo)) {
    if (valor.length === 1 && !permiteVacio) return { siguiente: [...valor], reemplazo: false }
    return { siguiente: valor.filter((t) => t !== tipo), reemplazo: false }
  }
  return { siguiente: [...valor, tipo], reemplazo: false }
}
