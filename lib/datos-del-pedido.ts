import { normalizarNivel } from '@/lib/education-context'

/** El texto más largo que se acepta de lo que escribe un alumno en una respuesta corta. */
export const LARGO_MAXIMO_RESPUESTA_CORTA = 2000

/** El nivel, sólo si es uno conocido (y escrito de forma canónica); si no, `undefined`. */
export function nivelConocido(valor: unknown): string | undefined {
  return typeof valor === 'string' ? (normalizarNivel(valor) ?? undefined) : undefined
}

/** El grado/año, sólo si parece uno («3er año», «5.º»): corto y sin símbolos raros. */
export function gradoConocido(valor: unknown): string | undefined {
  return typeof valor === 'string' && /^[\p{L}\p{N}º°.\s-]{1,20}$/u.test(valor) ? valor.trim() : undefined
}
