import { describe, expect, it } from 'vitest'
import type { Question } from '@/lib/types'
import { base, preguntasDeEjemplo } from '@/lib/pregunta-alumno.ejemplos'
import { preguntaParaElAlumno } from '@/lib/pregunta-alumno'
import { BYTES_MAXIMOS_RESPUESTA, estadoVisible, minutosSinLatido, resumenDeCasillas, seleccionAcotada, numerarPreguntas, ordenDelAlumno, type ProgresoDeFila, type ReveladaDeFila } from './en-vivo'
import { armarFilas, textoDeLaCorrecta, textoDeLaRespuesta } from './en-vivo-filas'

/** AO1 · el armado de la fila «1 2 3 …». Datos ficticios. */
const mc = (id: string, enunciado: string): Question => ({ ...base, id, type: 'multiple_choice', question: enunciado, options: ['A', 'B', 'C'], correctAnswer: 1 })
const tres = [mc('q1', 'Primera'), mc('q2', 'Segunda'), mc('q3', 'Tercera')]

const rev = (userId: string, questionId: string, extra: Partial<ReveladaDeFila> = {}): ReveladaDeFila => ({
  userId,
  questionId,
  intentoClave: 1,
  seleccion: { type: 'multiple_choice', value: 0 },
  isCorrect: true,
  creadoEl: '2026-12-06T10:00:00.000Z',
  ...extra,
})
const prog = (userId: string, questionId: string, extra: Partial<ProgresoDeFila> = {}): ProgresoDeFila => ({
  userId,
  questionId,
  intentoClave: 1,
  respuesta: null,
  respondida: false,
  abiertaDesde: '2026-12-06T10:00:00.000Z',
  actualizadaEl: '2026-12-06T10:00:00.000Z',
  ...extra,
})
const ana = { userId: 'ana', nombre: 'Ana', intentosGuardados: 0 }

describe('numeración del alumno', () => {
  it('es el orden en que el alumno recibe las preguntas: la sexta es la «Pregunta 6»', () => {
    const diez = Array.from({ length: 10 }, (_, i) => mc(`p${i + 1}`, `Enunciado ${i + 1}`))
    const n = numerarPreguntas(diez)
    expect(n[5]).toEqual({ numero: 6, id: 'p6', enunciado: 'Enunciado 6' })
    expect(ordenDelAlumno(diez).map((q) => q.id)).toEqual(diez.map((q) => q.id))
  })

  it('las opciones o pasos barajados por el servidor no cambian el número de la pregunta', () => {
    const [ordenar] = preguntasDeEjemplo.filter((q) => q.type === 'ordering')
    const n = numerarPreguntas([tres[0], ordenar, tres[2]])
    expect(n.map((p) => p.numero)).toEqual([1, 2, 3])
  })
})

describe('textoDeLaRespuesta', () => {
  it('lee la opción elegida y no inventa nada sin respuesta', () => {
    expect(textoDeLaRespuesta(tres[0], { type: 'multiple_choice', value: 2 })).toBe('C')
    expect(textoDeLaRespuesta(tres[0], { type: 'multiple_choice', value: null })).toBeNull()
    expect(textoDeLaRespuesta(tres[0], null)).toBeNull()
  })

  it('el orden se lee sobre los pasos que vio el alumno (barajados), no sobre los de la base', () => {
    const ordenar = preguntasDeEjemplo.find((q) => q.id === 'or')!
    const vistos = (preguntaParaElAlumno(ordenar) as unknown as { items: string[] }).items
    expect(textoDeLaRespuesta(ordenar, { type: 'ordering', value: [0, 1, 2, 3] })).toBe(vistos.join(' → '))
  })

  it('cada tipo da un texto', () => {
    const t = (id: string, sel: unknown) => textoDeLaRespuesta(preguntasDeEjemplo.find((q) => q.id === id)!, sel)
    expect(t('tf', { type: 'true_false', value: false })).toBe('Falso')
    expect(t('nu', { type: 'numeric', value: 3.5 })).toBe('3.5')
    expect(t('nu', { type: 'numeric', value: 0.75, texto: '3/4' })).toBe('3/4')
    expect(t('sa', { type: 'short_answer', value: ' una definición ' })).toBe('una definición')
    expect(t('mr', { type: 'multiple_response', value: [0, 2] })).toBe('a, c')
    expect(t('ma', { type: 'matching', value: ['DER-1', null, 'DER-3'] })).toBe('IZQ-1 → DER-1 · IZQ-2 → — · IZQ-3 → DER-3')
    expect(t('mw', { type: 'missing_word', value: 1 })).toBe('y')
  })

  it('corta las respuestas larguísimas', () => {
    expect(textoDeLaRespuesta(preguntasDeEjemplo.find((q) => q.id === 'sa')!, { type: 'short_answer', value: 'x'.repeat(2000) })!.length).toBe(400)
  })
})

describe('armarFilas', () => {
  const armar = (extra: Partial<Parameters<typeof armarFilas>[0]> = {}) =>
    armarFilas({ preguntas: tres, tipo: 'tarea', alumnos: [ana], reveladas: [], progreso: [], ahora: Date.parse('2026-12-06T10:10:00.000Z'), ...extra })

  it('AS3: las preguntas donde pidió pista (en el intento que se muestra) llevan la marca', () => {
    const [f] = armar({
      reveladas: [rev('ana', 'q1'), rev('ana', 'q2')],
      pistas: [
        { userId: 'ana', questionId: 'q2', intentoClave: 1 },
        { userId: 'ana', questionId: 'q3', intentoClave: 2 },
        { userId: 'beto', questionId: 'q1', intentoClave: 1 },
      ],
    })
    expect(f.casillas.map((c) => c.pidioPista)).toEqual([false, true, false])
  })

  it('AS3: sin pistas (sin la 063) ninguna casilla lleva marca', () => {
    const [f] = armar({ reveladas: [rev('ana', 'q1')] })
    expect(f.casillas.every((c) => c.pidioPista === false)).toBe(true)
  })

  it('sin nada: sin empezar y sin casillas', () => {
    expect(armar()[0]).toMatchObject({ estado: 'sin_empezar', intento: null, casillas: [], abierta: null, ultimaActividad: null })
  })

  it('en una tarea, lo fijado por la 057 da respondida, ✓/✗ y la respuesta', () => {
    const [f] = armar({ reveladas: [rev('ana', 'q1'), rev('ana', 'q2', { isCorrect: false, seleccion: { type: 'multiple_choice', value: 2 } })] })
    expect(f.estado).toBe('rindiendo')
    expect(f.casillas.map((c) => [c.numero, c.estado, c.acierto, c.respuesta])).toEqual([
      [1, 'respondida', true, 'A'],
      [2, 'respondida', false, 'C'],
      [3, 'sin_responder', null, null],
    ])
  })

  it('la pregunta abierta y desde cuándo salen del latido (060); es la última abierta sin responder', () => {
    const [f] = armar({
      reveladas: [rev('ana', 'q1')],
      progreso: [prog('ana', 'q1', { respondida: true }), prog('ana', 'q2', { abiertaDesde: '2026-12-06T10:05:00.000Z', actualizadaEl: '2026-12-06T10:05:00.000Z' })],
    })
    expect(f.abierta).toEqual({ numero: 2, desde: '2026-12-06T10:05:00.000Z' })
    expect(f.casillas[1].estado).toBe('abierta')
    expect(f.ultimaActividad).toBe('2026-12-06T10:05:00.000Z')
  })

  it('en un diagnóstico hay respuesta pero nunca ✓/✗, aunque haya filas de la 057', () => {
    const [f] = armar({
      tipo: 'diagnostico',
      reveladas: [rev('ana', 'q1')],
      progreso: [prog('ana', 'q2', { respondida: true, respuesta: { type: 'multiple_choice', value: 1 } })],
    })
    expect(f.casillas.every((c) => c.acierto === null)).toBe(true)
    expect(f.casillas[1]).toMatchObject({ estado: 'respondida', respuesta: 'B' })
  })

  it('una tarea sin devolución (sin 057) igual figura respondida por el latido, con acierto desconocido', () => {
    const [f] = armar({ progreso: [prog('ana', 'q1', { respondida: true, respuesta: { type: 'multiple_choice', value: 0 } })] })
    expect(f.casillas[0]).toMatchObject({ estado: 'respondida', acierto: null, respuesta: 'A' })
  })

  it('con el intento ya guardado muestra «terminó» con el último intento, sin pregunta abierta', () => {
    const [f] = armar({ alumnos: [{ ...ana, intentosGuardados: 1 }], reveladas: [rev('ana', 'q1')], progreso: [prog('ana', 'q2')] })
    expect(f.estado).toBe('termino')
    expect(f.intento).toBe(1)
    expect(f.abierta).toBeNull()
  })

  it('un segundo intento en curso no mezcla las filas del primero', () => {
    const [f] = armar({
      alumnos: [{ ...ana, intentosGuardados: 1 }],
      reveladas: [rev('ana', 'q1'), rev('ana', 'q2'), rev('ana', 'q3'), rev('ana', 'q1', { intentoClave: 2, isCorrect: false })],
    })
    expect(f.estado).toBe('rindiendo')
    expect(f.intento).toBe(2)
    expect(f.casillas.map((c) => c.estado)).toEqual(['respondida', 'sin_responder', 'sin_responder'])
  })

  it('las filas de un alumno no se mezclan con las de otro', () => {
    const filas = armar({ alumnos: [ana, { userId: 'beto', nombre: 'Beto', intentosGuardados: 0 }], reveladas: [rev('ana', 'q1')] })
    expect(filas[0].casillas[0].estado).toBe('respondida')
    expect(filas[1].estado).toBe('sin_empezar')
  })
})

describe('«Dejó a medias»', () => {
  const ahora = Date.parse('2026-12-06T11:00:00.000Z')
  const armar = (hasta: string) =>
    armarFilas({ preguntas: tres, tipo: 'tarea', alumnos: [ana], reveladas: [], progreso: [prog('ana', 'q1', { abiertaDesde: hasta, actualizadaEl: hasta })], ahora })[0]

  it('con la última actividad de hace más de 30 min deja de estar rindiendo', () => {
    const f = armar('2026-12-06T10:20:00.000Z')
    expect(f.estado).toBe('a_medias')
    expect(f.abierta).toBeNull()
    expect(f.ultimaActividad).toBe('2026-12-06T10:20:00.000Z')
  })
  it('con actividad reciente sigue rindiendo', () => {
    expect(armar('2026-12-06T10:40:00.000Z').estado).toBe('rindiendo')
  })
})

describe('seleccionAcotada', () => {
  it('guarda sólo type, value y texto', () => {
    const a = seleccionAcotada({ type: 'numeric', value: 3, texto: '3', basura: 'x'.repeat(50), otra: { a: 1 } })
    expect(a).toEqual({ type: 'numeric', value: 3, texto: '3' })
  })
  it('null si pasa de ~8 KB o no es una selección', () => {
    expect(seleccionAcotada({ type: 'essay', value: 'x'.repeat(BYTES_MAXIMOS_RESPUESTA) })).toBeNull()
    expect(seleccionAcotada(null)).toBeNull()
    expect(seleccionAcotada({ value: 1 })).toBeNull()
  })
})

describe('AO7 · respuesta numérica con más de un dígito', () => {
  const num = { ...base, id: 'n1', type: 'numeric', question: '¿Cuánto es 7 + 5?', correctAnswer: 12 } as Question
  it('«12» se ve «12», con el texto o sólo con el valor, también tras guardarse acotada', () => {
    expect(textoDeLaRespuesta(num, { type: 'numeric', value: 12, texto: '12' })).toBe('12')
    expect(textoDeLaRespuesta(num, { type: 'numeric', value: 12 })).toBe('12')
    const guardada = seleccionAcotada({ type: 'numeric', value: 12, texto: '12', otra: 'cosa' })
    expect(textoDeLaRespuesta(num, JSON.parse(JSON.stringify(guardada)))).toBe('12')
  })
})

describe('AO7 · la correcta, sólo para el docente', () => {
  it('lee la correcta de cada tipo sobre la pregunta completa', () => {
    expect(textoDeLaCorrecta(tres[0])).toBe('B')
    expect(textoDeLaCorrecta({ ...base, id: 'n', type: 'numeric', correctAnswer: 12 } as Question)).toBe('12')
    expect(textoDeLaCorrecta({ ...base, id: 'v', type: 'true_false', correctAnswer: false } as Question)).toBe('Falso')
  })
  it('las casillas de una tarea la traen; las de un diagnóstico, no', () => {
    const [f] = armarFilas({ preguntas: tres, tipo: 'tarea', alumnos: [ana], reveladas: [rev('ana', 'q1')], progreso: [], ahora: Date.parse('2026-12-06T10:01:00.000Z') })
    expect(f.casillas[0].correcta).toBe('B')
    const [d] = armarFilas({ preguntas: tres, tipo: 'diagnostico', alumnos: [ana], reveladas: [rev('ana', 'q1')], progreso: [], ahora: Date.parse('2026-12-06T10:01:00.000Z') })
    expect(d.casillas[0].correcta).toBeNull()
  })
})

describe('AO7 · «rindiendo» que envejece', () => {
  const t = (min: number) => Date.parse('2026-12-06T10:00:00.000Z') + min * 60_000
  const fila = { estado: 'rindiendo' as const, ultimaActividad: '2026-12-06T10:00:00.000Z' }
  it('hasta 5 minutos sigue rindiendo (EQD2.2); después, dejó de responder', () => {
    expect(estadoVisible(fila, t(1))).toBe('rindiendo')
    expect(estadoVisible(fila, t(5))).toBe('rindiendo')
    expect(estadoVisible(fila, t(6))).toBe('dejo_de_responder')
    expect(minutosSinLatido(fila.ultimaActividad, t(5))).toBe(5)
  })
  it('los otros estados no cambian', () => {
    expect(estadoVisible({ estado: 'termino', ultimaActividad: fila.ultimaActividad }, t(60))).toBe('termino')
    expect(estadoVisible({ estado: 'a_medias', ultimaActividad: fila.ultimaActividad }, t(60))).toBe('a_medias')
  })
  it('resume la fila larga', () => {
    const c = (estado: 'respondida' | 'sin_responder', acierto: boolean | null) => ({ numero: 1, id: 'x', estado, acierto, respuesta: null, correcta: null, pidioPista: false })
    expect(resumenDeCasillas([c('respondida', true), c('respondida', false), c('respondida', null), c('sin_responder', null)])).toEqual({ respondidas: 3, total: 4, correctas: 1, incorrectas: 1 })
  })
})

import { abiertaVigente as abiertaVigenteLS13 } from '@/lib/en-vivo'
describe('LS13 · abiertaVigente', () => {
  const ahora = Date.parse('2026-12-09T12:00:00Z')
  const hace = (ms: number) => new Date(ahora - ms).toISOString()
  it('latido viejo (más de 5 min) → sin «hace X»', () => {
    expect(abiertaVigenteLS13({ abierta: { numero: 4, desde: hace(60_000) }, ultimaActividad: hace(6 * 60_000) }, ahora)).toBe(false)
  })
  it('abierta desde hace 58 h → no vigente', () => {
    expect(abiertaVigenteLS13({ abierta: { numero: 4, desde: hace(58 * 3_600_000) }, ultimaActividad: hace(10_000) }, ahora)).toBe(false)
  })
  it('latido fresco y abierta reciente → vigente; sin abierta → no', () => {
    expect(abiertaVigenteLS13({ abierta: { numero: 4, desde: hace(60_000) }, ultimaActividad: hace(10_000) }, ahora)).toBe(true)
    expect(abiertaVigenteLS13({ abierta: null, ultimaActividad: hace(10_000) }, ahora)).toBe(false)
  })
})
