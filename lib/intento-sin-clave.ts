/**
 * AL0 · El repaso de un intento terminado de una TAREA no entrega la clave
 * mientras al alumno le queden intentos de esa tarea: lo que eligió y si
 * acertó, sí; la respuesta correcta y la explicación, no. Cuando ya no le
 * quedan intentos o la tarea cerró, se devuelve completo como antes.
 */

import { leerMarcaDelDocente } from '@/lib/cortas-revisadas'

/** Del `answer_payload`, sólo lo que eligió el alumno (el resto delata la correcta). */
const CAMPOS_ELEGIDOS = ['selectedAnswer', 'selectedAnswers', 'selectedValue', 'selectedText', 'selectedRights', 'selectedOrder', 'selectedChoices']
/** AQ7 · Del ensayo, la devolución del docente: no delata clave (los ensayos no tienen una). */
const CAMPOS_DE_CORRECCION = ['estadoDeCorreccion', 'correccion']
/**
 * BO3 · Una corta que la docente revisó: pasa la marca («Revisada por tu profe»), solo `{ valoracion, nota }`. La nota es
 * texto de la docente para el alumno, no una clave. Lo que dijo la IA (`correccionIa`) NO pasa: su motivo puede nombrar
 * la respuesta correcta.
 */
const CAMPO_REVISADA = 'corregidaPorDocente'

export function respuestaSinClave<T extends object>(fila: T): T {
  const f = { ...(fila as Record<string, unknown>) }
  f.correct_answer = null
  f.explanation = ''
  if ('error_explanation' in f) f.error_explanation = null
  const payload = f.answer_payload
  if (payload && typeof payload === 'object') {
    const p = payload as Record<string, unknown>
    // La devolución sólo pasa en un ensayo (Moodle a veces lo guarda como short_answer con `tipo: 'essay'`).
    const esEnsayo = f.question_type === 'essay' || p.tipo === 'essay'
    const pasan = Object.fromEntries(Object.entries(p).filter(([k]) => CAMPOS_ELEGIDOS.includes(k) || (esEnsayo && CAMPOS_DE_CORRECCION.includes(k))))
    const marca = leerMarcaDelDocente(p)
    f.answer_payload = marca ? { ...pasan, [CAMPO_REVISADA]: { valoracion: marca.valoracion, nota: marca.nota } } : pasan
  }
  return f as T
}
