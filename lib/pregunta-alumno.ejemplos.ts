import type { Question } from '@/lib/types'

/** Datos de prueba de AL0: una pregunta de cada tipo, con marcas que delatan la respuesta si viajan. */
export const base = { topic: 't1', topicName: 'Tema', explanation: 'LA EXPLICACION SECRETA', rejectionNote: 'NOTA DEL DOCENTE', origin: 'editada' as const }

export const preguntasDeEjemplo: Question[] = [
  { ...base, id: 'mc', type: 'multiple_choice', question: 'Elegí', options: ['A', 'B', 'C', 'D'], correctAnswer: 2 },
  { ...base, id: 'tf', type: 'true_false', question: 'V o F', correctAnswer: true },
  { ...base, id: 'nu', type: 'numeric', question: 'Cuánto es', correctAnswer: 777.5, tolerance: 0.125 },
  {
    ...base,
    id: 'nf',
    type: 'numeric',
    question: 'Fracción',
    correctAnswer: 0.75,
    fraccion: { numerador: 3, denominador: 4 },
    exigeIrreducible: true,
    admiteMixto: true,
  },
  { ...base, id: 'sa', type: 'short_answer', question: 'Definí', acceptedAnswers: ['RESPUESTA-ACEPTADA-1', 'RESPUESTA-ACEPTADA-2'] },
  { ...base, id: 'mr', type: 'multiple_response', question: 'Varias', options: ['a', 'b', 'c', 'd'], correctAnswers: [0, 3] },
  {
    ...base,
    id: 'ma',
    type: 'matching',
    question: 'Unir',
    pairs: [
      { left: 'IZQ-1', right: 'DER-1' },
      { left: 'IZQ-2', right: 'DER-2' },
      { left: 'IZQ-3', right: 'DER-3' },
    ],
    distractors: ['DER-EXTRA'],
  },
  { ...base, id: 'or', type: 'ordering', question: 'Ordená', items: ['PRIMERO', 'SEGUNDO', 'TERCERO', 'CUARTO'] },
  {
    ...base,
    id: 'gs',
    type: 'gapselect',
    question: 'Completá',
    text: 'Uno [[1]] dos [[2]] tres [[3]]',
    choices: ['H-UNO', 'H-DOS', 'H-TRES', 'H-EXTRA'],
  },
  { ...base, id: 'dd', type: 'ddwtos', question: 'Arrastrá', text: 'a [[1]] b [[2]] c [[3]]', choices: ['W-UNO', 'W-DOS', 'W-TRES'] },
  { ...base, id: 'mw', type: 'missing_word', question: 'Palabra', text: 'La [[1]] falta', options: ['x', 'y', 'z'], correctAnswer: 1 },
  {
    ...base,
    id: 'ca',
    type: 'calculated',
    question: 'Con 3 y 4',
    plantilla: 'Con {a} y {b}',
    formula: 'FORMULA-SECRETA a+b',
    variables: [{ name: 'a', min: 1, max: 9, decimals: 0 }],
    valores: { a: 3, b: 4 },
    correctAnswer: 4242.5,
    tolerance: 0.01,
  },
  { ...base, id: 'es', type: 'essay', question: 'Desarrollá', rubrica: [{ criterio: 'Claridad' }] },
]

