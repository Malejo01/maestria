/**
 * AK · Un diagnóstico no es una nota. El alumno rinde y listo: ni el historial
 * ni el detalle del intento le devuelven puntaje, aprobado, correctas ni cuál
 * respondió bien. El docente lo sigue viendo por sus propias pantallas.
 *
 * Esto se aplica en el servidor: el dato no sale hacia el alumno, no sólo se
 * esconde en la interfaz. No borra nada: los datos quedan en la base.
 */

import { sinMarcaDeVersion } from '@/lib/duplicar-tarea'

/** Los campos de un intento que dicen cómo le fue. */
const CAMPOS_DE_RESULTADO = ['score', 'passed', 'correct_answers', 'incorrect_answers'] as const

/** El `tipo` de un cuestionario del docente que lo vuelve un diagnóstico. */
export const TIPO_DIAGNOSTICO = 'diagnostico'

export function esTipoDiagnostico(tipo: unknown): boolean {
  return tipo === TIPO_DIAGNOSTICO
}

/**
 * La fila de un intento tal como la ve el alumno: si es de un diagnóstico, sin
 * el resultado y marcada `diagnostico: true`; si no, igual que antes.
 */
export function intentoParaElAlumno<T extends object>(fila: T): Omit<T, 'es_diagnostico' | 'es_autodidacta'> & { diagnostico?: true; autodidacta?: true } {
  const { es_diagnostico: esDiagnostico, es_autodidacta: esAutodidacta, ...resto } = fila as T & { es_diagnostico?: unknown; es_autodidacta?: unknown }
  // EQD4.1: el título de la tarea, sin la marca que solo le sirve a la docente.
  const conTitulo = resto as { title?: unknown }
  if (typeof conTitulo.title === 'string') conTitulo.title = sinMarcaDeVersion(conTitulo.title)
  if (esDiagnostico === true) {
    const visible: Record<string, unknown> = { ...resto }
    for (const campo of CAMPOS_DE_RESULTADO) delete visible[campo]
    return { ...visible, diagnostico: true } as never
  }
  // BJ7: «Me preparo solo» no lleva nota: sin puntaje ni aprobado; la cuenta de aciertos se conserva («7 de 10 bien»).
  if (esAutodidacta === true) {
    const visible: Record<string, unknown> = { ...resto }
    delete visible.score
    delete visible.passed
    return { ...visible, autodidacta: true } as never
  }
  return resto as never
}
