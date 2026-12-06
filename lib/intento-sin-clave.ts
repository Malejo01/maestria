/**
 * AL0 · El repaso de un intento terminado de una TAREA no entrega la clave
 * mientras al alumno le queden intentos de esa tarea: lo que eligió y si
 * acertó, sí; la respuesta correcta y la explicación, no. Cuando ya no le
 * quedan intentos o la tarea cerró, se devuelve completo como antes.
 */

/** Del `answer_payload`, sólo lo que eligió el alumno (el resto delata la correcta). */
const CAMPOS_ELEGIDOS = ['selectedAnswer', 'selectedAnswers', 'selectedValue', 'selectedText', 'selectedRights', 'selectedOrder', 'selectedChoices']
/** AQ7 · Del ensayo, la devolución del docente: no delata clave (los ensayos no tienen una). */
const CAMPOS_DE_CORRECCION = ['estadoDeCorreccion', 'correccion']

export function respuestaSinClave<T extends object>(fila: T): T {
  const f = { ...(fila as Record<string, unknown>) }
  f.correct_answer = null
  f.explanation = ''
  if ('error_explanation' in f) f.error_explanation = null
  const payload = f.answer_payload
  if (payload && typeof payload === 'object') {
    f.answer_payload = Object.fromEntries(Object.entries(payload as Record<string, unknown>).filter(([k]) => CAMPOS_ELEGIDOS.includes(k) || CAMPOS_DE_CORRECCION.includes(k)))
  }
  return f as T
}
