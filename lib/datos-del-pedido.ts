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

/**
 * LS280 · Los topes de lo que el cliente le manda a una ruta de IA. Un pedido más largo es un 400 antes de abrir la
 * fila de uso: lo que no cabe no viaja al modelo (tamaño, costo, y texto de relleno para torcer la consigna).
 */
export const LARGOS_DEL_PEDIDO = {
  /** Un enunciado, la pregunta anterior, el texto de una opción elegida. */
  enunciado: 4000,
  /** Cada opción. */
  opcion: 1000,
  /** Cuántas opciones. */
  opciones: 12,
  /** Tema, materia, tipo de confusión. Es generoso a propósito: un tema de un programa puede ser un párrafo. */
  tema: 1000,
  /** L68-1 · Nivel, año y dificultad: van al prompt tal como vienen. */
  nivelOGrado: 100,
  /** Las referencias pedagógicas del grupo y el diagnóstico de la duda. */
  contexto: 3000,
  /** Una pregunta entera (con opciones y explicación) vista como JSON. */
  pregunta: 20000,
} as const

/** Sin valor, o un texto de a lo sumo `max` caracteres. Un número, un objeto o un texto largo no valen. */
export function textoDentroDelLargo(valor: unknown, max: number): boolean {
  if (valor === undefined || valor === null) return true
  return typeof valor === 'string' && valor.length <= max
}

/** Sin valor, o una lista corta de textos cortos. */
export function opcionesDentroDelLimite(valor: unknown): boolean {
  if (valor === undefined || valor === null) return true
  return (
    Array.isArray(valor) &&
    valor.length <= LARGOS_DEL_PEDIDO.opciones &&
    valor.every((o) => typeof o === 'string' && o.length <= LARGOS_DEL_PEDIDO.opcion)
  )
}
