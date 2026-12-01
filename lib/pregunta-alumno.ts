/**
 * AL0 · Lo que un alumno recibe de una pregunta ANTES de responderla.
 *
 * Antes, `GET /api/student/assignments/[id]` mandaba la pregunta entera: con
 * las herramientas del navegador se leía `correctAnswer`, las respuestas
 * aceptadas, el orden correcto, los pares... antes de contestar. Ahora el
 * servidor manda sólo lo que hace falta para dibujar el campo de respuesta, y
 * la corrección (y la explicación) vuelven recién después de responder, por
 * `POST /api/student/assignments/[id]/corregir`.
 *
 * Qué se quita o se desordena, por tipo:
 *  - multiple_choice, missing_word, true_false: sin `correctAnswer`.
 *  - multiple_response: sin `correctAnswers`.
 *  - numeric: sin `correctAnswer` ni `tolerance`; de `fraccion` queda sólo la
 *    señal de «se responde con fracción» (valores neutros).
 *  - calculated: sin `correctAnswer`, `tolerance`, `formula`, `plantilla`
 *    ni `variables` (con la fórmula y los valores se calcula la respuesta).
 *  - short_answer: sin `acceptedAnswers`.
 *  - matching: sólo los elementos de la izquierda; las respuestas (las de los
 *    pares más los distractores) van barajadas en `distractors`, sin pareja.
 *  - ordering: los elementos barajados (ya no «en el orden correcto»).
 *  - gapselect / ddwtos: las palabras barajadas (ya no «la correcta de cada
 *    hueco primero»).
 *  - essay: igual (la rúbrica es lo que se le muestra).
 *  - en todas: la explicación vacía y sin la nota de rechazo del docente.
 *
 * El orden barajado depende del id y del secreto del servidor (no se puede
 * repetir desde afuera) y es siempre el mismo; al corregir, el cliente manda lo
 * elegido y `seleccionAlEspacioCompleto` (lib/seleccion-alumno.ts) lo lleva al
 * orden de la base comparando textos.
 */
import type { Question } from '@/lib/types'
import { createHmac } from 'node:crypto'
import { barajarFijo, respuestasDelEmparejamiento } from '@/lib/tipos-moodle'
import { secretoDelServidor } from '@/lib/secreto-servidor'

/**
 * La semilla del barajado: una HMAC con el secreto del servidor. Con una
 * semilla pública (el id de la pregunta) cualquiera podía repetir el barajado
 * y volver al orden correcto.
 */
function semilla(id: string, tipo: string): string {
  return createHmac('sha256', secretoDelServidor()).update(`baraja
${tipo}
${id}`).digest('hex')
}

export function preguntaParaElAlumno(q: Question): Question {
  // Se arma con lo que se conserva, no quitando campos de una copia: una
  // propiedad nueva en `Question` no viaja al alumno por descuido.
  const comun = {
    id: q.id,
    topic: q.topic,
    topicName: q.topicName,
    question: q.question,
    explanation: '',
    ...(q.grafico ? { grafico: q.grafico } : {}),
  }
  switch (q.type) {
    case 'multiple_choice':
      return { ...comun, type: 'multiple_choice', options: q.options } as unknown as Question
    case 'missing_word':
      return { ...comun, type: 'missing_word', text: q.text, options: q.options } as unknown as Question
    case 'true_false':
      return { ...comun, type: 'true_false' } as unknown as Question
    case 'multiple_response':
      return { ...comun, type: 'multiple_response', options: q.options } as unknown as Question
    case 'numeric':
      return {
        ...comun,
        type: 'numeric',
        ...(q.fraccion ? { fraccion: { numerador: 1, denominador: 1 } } : {}),
        ...(q.admiteMixto ? { admiteMixto: true } : {}),
        ...(q.exigeIrreducible ? { exigeIrreducible: true } : {}),
        ...(q.forma ? { forma: q.forma } : {}),
      } as unknown as Question
    case 'calculated':
      return { ...comun, type: 'calculated' } as unknown as Question
    case 'short_answer':
      return { ...comun, type: 'short_answer', acceptedAnswers: [] }
    case 'matching':
      return {
        ...comun,
        type: 'matching',
        pairs: q.pairs.map((p) => ({ left: p.left, right: '' })),
        distractors: barajarFijo(respuestasDelEmparejamiento(q), semilla(q.id, 'm')),
      }
    case 'ordering':
      return { ...comun, type: 'ordering', items: barajarFijo(q.items, semilla(q.id, 'o')) }
    case 'gapselect':
    case 'ddwtos':
      return { ...comun, type: q.type, text: q.text, choices: barajarFijo(q.choices, semilla(q.id, 'g')) }
    case 'essay':
      return { ...comun, type: 'essay', rubrica: q.rubrica }
    default:
      // Un tipo que todavía no conoce esta función: sólo el enunciado.
      return { ...comun, type: (q as { type: Question['type'] }).type } as unknown as Question
  }
}

export function preguntasParaElAlumno(preguntas: Question[]): Question[] {
  return preguntas.map(preguntaParaElAlumno)
}

