/**
 * AL0 · El repaso de un intento terminado de una TAREA no entrega la clave
 * mientras al alumno le queden intentos de esa tarea: lo que eligió y si
 * acertó, sí; la respuesta correcta y la explicación, no. Cuando ya no le
 * quedan intentos o la tarea cerró, se devuelve completo como antes.
 */

import { leerMarcaDelDocente } from '@/lib/cortas-revisadas'
import { esTipoMoodle, respuestaEnPartes } from '@/lib/tipos-moodle'
import type { Answer } from '@/lib/types'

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

/**
 * EQD8.3 · Lo elegido por piezas, para dibujar cada una sola (el «$» de un precio no se aparea con el de una fórmula). Se arma
 * con el payload entero, y solo sale si juntas son exactamente el `selectedText` que ya viaja: no puede agregar nada.
 */
function partesDeLoElegido(questionType: string, payload: Record<string, unknown>): string[] | null {
  const tipo = esTipoMoodle(questionType) ? questionType : payload.tipo
  if (!esTipoMoodle(tipo) || typeof payload.selectedText !== 'string') return null
  try {
    const partes = respuestaEnPartes({ ...payload, type: tipo } as unknown as Answer, 'selected')
    return partes && partes.length > 1 && partes.join('') === payload.selectedText ? partes : null
  } catch {
    // Una fila de antes sin todos los campos: viaja solo el texto, como siempre.
    return null
  }
}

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
    const partes = partesDeLoElegido(String(f.question_type ?? ''), p)
    // EQE2.1 · Cuánto sumó no delata nada, y sin eso un ensayo de 7,5 decía que sumaba entero.
    if (typeof p.puntaje === 'number') pasan.puntaje = p.puntaje
    // EQE3 · Que la docente corrigió la clave se dice; cuál es, no.
    if (p.claveCorregida === true) pasan.claveCorregida = true
    // EQE5.2: que no cuenta se dice siempre.
    if (p.noCuenta === true) pasan.noCuenta = true
    const conPartes = partes ? { ...pasan, partesElegidas: partes } : pasan
    f.answer_payload = marca ? { ...conPartes, [CAMPO_REVISADA]: { valoracion: marca.valoracion, nota: marca.nota } } : conPartes
  }
  return f as T
}
