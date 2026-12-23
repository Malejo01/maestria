import { describe, expect, it } from 'vitest'
import { armarBorrador, serializarBorrador, claveDeBorrador, type Almacen } from './borrador-cuestionario'
import { armarBorradorDelTP, claveDelTP } from './borrador-del-trabajo-practico'
import { empezadoDeLaMateria } from './empezado-de-la-materia'
import { MINIMO_RESPUESTA, type Consigna } from './trabajo-practico'
import type { Answer, Question, QuizConfig } from './types'

const AHORA = new Date('2026-12-20T15:00:00.000Z')
const pregunta = (id: string) => ({ id, type: 'multiple_choice', question: id, options: ['a', 'b', 'c', 'd'], correctAnswer: 0, explanation: '', topic: 't', topicName: 'Tema' }) as Question
const respuesta = (questionId: string) =>
  ({ type: 'multiple_choice', questionId, questionText: '', isCorrect: true, topic: 't', topicName: 'Tema', explanation: '', options: ['a', 'b', 'c', 'd'], selectedAnswer: 0, correctAnswer: 0 }) as Answer
const config = (programId: number, tipo: 'practica' | 'simulacro' = 'practica') =>
  ({ subject: `autodidacta-${programId}`, subjectName: 'Materia', topics: [], mode: 'practico', questionCount: 5, autodidacta: { programId, tipo } }) as unknown as QuizConfig
const cinco = Array.from({ length: 5 }, (_, i) => pregunta(`q${i + 1}`))

function cuestionario(programId: number, respondidas: number, ahora = AHORA) {
  return armarBorrador({ config: config(programId), questions: cinco, answers: cinco.slice(0, respondidas).map((q) => respuesta(q.id)), currentIndex: respondidas, startedAt: null }, { ahora })!
}
const consigna = (id: string): Consigna => ({ id, tema: 'T', tipo: 'explicar', enunciado: `Explicá ${id}.`, guia: 'g', criterios: ['a', 'b'] })
function trabajo(programId: number, emitidoEn = AHORA.getTime()) {
  return armarBorradorDelTP({ programId, temas: ['T'], consignas: [consigna('c1'), consigna('c2'), consigna('c3')], firma: 'f', emitidoEn, textos: { c1: 'x'.repeat(MINIMO_RESPUESTA), c2: 'x'.repeat(MINIMO_RESPUESTA) } }, { ahora: new Date(emitidoEn) })
}

function almacen(tiraAlLeer = false) {
  const datos = new Map<string, string>()
  const llamadas = { setItem: 0, removeItem: 0 }
  const a: Almacen = {
    getItem: (k) => {
      if (tiraAlLeer) throw new Error('bloqueado')
      return datos.get(k) ?? null
    },
    setItem: (k, v) => {
      llamadas.setItem += 1
      datos.set(k, v)
    },
    removeItem: (k) => {
      llamadas.removeItem += 1
      datos.delete(k)
    },
  }
  // Se siembra directo en el mapa para no contar las escrituras de la preparación.
  return { a, datos, llamadas }
}

describe('CP1 · empezadoDeLaMateria', () => {
  it('un cuestionario válido de 3 de 5', () => {
    const { a, datos } = almacen()
    datos.set(claveDeBorrador('u1', 'materia-7'), serializarBorrador(cuestionario(7, 3)))
    expect(empezadoDeLaMateria(a, 'u1', 7, AHORA)).toEqual({ tipo: 'cuestionario', respondidas: 3, total: 5 })
  })

  it('con el cuestionario vencido y un TP vigente, el TP', () => {
    const { a, datos } = almacen()
    const viejo = cuestionario(7, 3, new Date('2026-12-01T15:00:00.000Z'))
    datos.set(claveDeBorrador('u1', 'materia-7'), serializarBorrador(viejo))
    datos.set(claveDelTP('u1', 7), JSON.stringify(trabajo(7)))
    expect(empezadoDeLaMateria(a, 'u1', 7, AHORA)).toEqual({ tipo: 'trabajo', conRespuesta: 2, total: 3 })
  })

  it('con los dos válidos, el cuestionario', () => {
    const { a, datos } = almacen()
    datos.set(claveDeBorrador('u1', 'materia-7'), serializarBorrador(cuestionario(7, 2)))
    datos.set(claveDelTP('u1', 7), JSON.stringify(trabajo(7)))
    expect(empezadoDeLaMateria(a, 'u1', 7, AHORA)?.tipo).toBe('cuestionario')
  })

  it('el borrador de otra persona o de otra materia no cuenta', () => {
    const { a, datos } = almacen()
    datos.set(claveDeBorrador('u1', 'materia-7'), serializarBorrador(cuestionario(7, 3)))
    datos.set(claveDelTP('u1', 8), JSON.stringify(trabajo(8)))
    expect(empezadoDeLaMateria(a, 'u2', 7, AHORA)).toBeNull()
    expect(empezadoDeLaMateria(a, 'u1', 9, AHORA)).toBeNull()
    expect(empezadoDeLaMateria(a, null, 7, AHORA)).toBeNull()
  })

  it('con el almacén en null o que tira al leer, null', () => {
    expect(empezadoDeLaMateria(null, 'u1', 7, AHORA)).toBeNull()
    expect(empezadoDeLaMateria(almacen(true).a, 'u1', 7, AHORA)).toBeNull()
  })

  it('no escribe ni borra, tampoco con un TP vencido o un dato roto', () => {
    const { a, datos, llamadas } = almacen()
    datos.set(claveDeBorrador('u1', 'materia-7'), serializarBorrador(cuestionario(7, 3)))
    datos.set(claveDelTP('u1', 8), JSON.stringify(trabajo(8, AHORA.getTime() - 8 * 24 * 3_600_000 /* CQ3: el TP vence a los 7 días */)))
    datos.set(claveDelTP('u1', 9), '{roto')
    expect(empezadoDeLaMateria(a, 'u1', 7, AHORA)).not.toBeNull()
    expect(empezadoDeLaMateria(a, 'u1', 8, AHORA)).toBeNull()
    expect(empezadoDeLaMateria(a, 'u1', 9, AHORA)).toBeNull()
    expect(llamadas).toEqual({ setItem: 0, removeItem: 0 })
    expect(datos.has(claveDelTP('u1', 8))).toBe(true)
  })

  it('el simulacro no se guarda y no aparece', () => {
    const b = armarBorrador({ config: config(7, 'simulacro'), questions: cinco, answers: [respuesta('q1')], currentIndex: 1, startedAt: null }, { ahora: AHORA })
    expect(b).toBeNull()
  })
})

