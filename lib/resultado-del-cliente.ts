/**
 * LS365 · Lo que `/api/quiz/save-result` toma del cuerpo sin poder comprobarlo. Lo manda cualquier alumno o invitado, así que
 * antes de tocar la base se mira la forma: una cifra que no es un entero chico, un texto de 1 MB o un `answers` enorme dan 400
 * (antes: un 500 de la base, que el cliente reintentaba para siempre, o filas gigantes).
 *
 * En una tarea las cifras (`totalQuestions`, `correctAnswers`, `score`...) se recalculan con las preguntas guardadas y las del
 * cliente se descartan: ahí solo se exige la forma de los textos. En la práctica libre se guardan tal cual, así que se exigen.
 */
/**
 * LS365b · Los topes son holgados a propósito: un 4xx no se reintenta (lib/guardado-pendiente.ts), así que un falso 400 pierde el
 * resultado de un alumno. Solo frenan lo que ningún cliente real manda (textos de 1 MB, miles de temas).
 */
const MAX_TEXTO = 1000
export const MAX_TEMAS_DEL_RESULTADO = 1000
export const MAX_PREGUNTAS_DEL_RESULTADO = 500
export const MAX_BYTES_DE_RESPUESTAS = 1_000_000

const textoCorto = (v: unknown) => typeof v === 'string' && v.length <= MAX_TEXTO
const entero = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_PREGUNTAS_DEL_RESULTADO

function tema(v: unknown): boolean {
  if (typeof v === 'string') return textoCorto(v)
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false
  const { name, id } = v as { name?: unknown; id?: unknown }
  if (name === undefined && id === undefined) return false // un objeto sin nombre ni id no es un tema
  return (name === undefined || textoCorto(name)) && (id === undefined || textoCorto(id) || typeof id === 'number')
}

export function resultadoDelClienteValido(body: Record<string, unknown>, opciones: { conTarea: boolean }): boolean {
  const { subject, mode, topics, totalQuestions, correctAnswers, ungradedAnswers, score, answers } = body
  if (answers !== undefined && answers !== null) {
    if (!Array.isArray(answers) || answers.length > MAX_PREGUNTAS_DEL_RESULTADO) return false
    if (JSON.stringify(answers).length > MAX_BYTES_DE_RESPUESTAS) return false
  }
  // Materia, modo y temas se guardan tal cual también en una tarea: solo se frena lo enorme.
  if (subject !== undefined && subject !== null && !textoCorto(subject)) return false
  if (mode !== undefined && mode !== null && !(typeof mode === 'string' && mode.length <= 50)) return false
  if (topics !== undefined && topics !== null) {
    if (Array.isArray(topics)) {
      if (topics.length > MAX_TEMAS_DEL_RESULTADO || !topics.every(tema)) return false
    } else if (!tema(topics)) return false
  }
  // En una tarea las cifras se recalculan con lo guardado: las del cliente no importan.
  if (opciones.conTarea) return true
  if (!entero(totalQuestions) || !entero(correctAnswers)) return false
  if (ungradedAnswers !== undefined && ungradedAnswers !== null && !entero(ungradedAnswers)) return false
  if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 10) return false
  return true
}

/** LS479b · El `codigo` del 409 de save-result: el pendiente lo mandó otra cuenta (`duenio` no es quien está ahora). */
export const CODIGO_DE_OTRA_CUENTA = 'resultado_de_otra_cuenta'
