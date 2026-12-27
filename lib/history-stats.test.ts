import { describe, expect, it } from 'vitest'
import { computeHistoryStats, practicasPersonalesFiltradas } from './history-stats'
import type { ReinforceTopic, SubjectModeTotals } from '@/lib/types'

const fila = (over: Partial<SubjectModeTotals> = {}): SubjectModeTotals => ({
  subject: 'Álgebra I',
  mode: 'practico',
  attempts: 1,
  correct: 8,
  graded: 10,
  ...over,
})

const tarea = (over: Partial<SubjectModeTotals> = {}) => fila({ deTarea: true, ...over })

describe('L6 · «Tareas con nota» cuenta solo tareas; las prácticas van aparte', () => {
  const totales = [
    tarea({ subject: 'Álgebra I', mode: 'practico', attempts: 2 }),
    fila({ subject: 'Álgebra I', mode: 'practico', attempts: 4, deTarea: false }),
    fila({ subject: 'Álgebra I', mode: 'teorico', attempts: 1 }), // sin `deTarea`: práctica
    tarea({ subject: 'Historia', mode: 'teorico', attempts: 3 }),
  ]

  it('«total» son los intentos con tarea y «practicas» los demás', () => {
    const s = computeHistoryStats(totales, [], 'all', 'all')
    expect(s.total).toBe(5)
    expect(s.practicas).toBe(5)
  })
  it('sigue los filtros de materia y de modo', () => {
    expect(computeHistoryStats(totales, [], 'Álgebra I', 'all')).toMatchObject({ total: 2, practicas: 5 })
    expect(computeHistoryStats(totales, [], 'Álgebra I', 'teorico')).toMatchObject({ total: 0, practicas: 1 })
  })
  it('sin tareas, el total es 0 aunque haya prácticas, y no hay nota', () => {
    const s = computeHistoryStats([fila({ attempts: 6 })], [], 'all', 'all')
    expect(s.total).toBe(0)
    expect(s.practicas).toBe(6)
    expect(s.notaDeTareas).toBeNull()
  })
  it('no hay más un «promedio» de práctica', () => {
    expect('promedio' in computeHistoryStats(totales, [], 'all', 'all')).toBe(false)
  })
  it('la nota sale solo de las tareas, aunque la práctica tenga respuestas calificadas', () => {
    const mejores = [{ subject: 'Física', mode: 'practico' as const, correct: 9, graded: 10 }]
    const s = computeHistoryStats([tarea({ subject: 'Física', correct: 18, graded: 20 }), fila({ subject: 'Física', correct: 5, graded: 20 })], [], 'Física', 'all', mejores)
    expect(s.notaDeTareas).toBe(9)
  })
})

describe('computeHistoryStats — temas a reforzar', () => {
  const temas: ReinforceTopic[] = [
    { subject: 'Álgebra I', topicId: 'factoreo' },
    { subject: 'Álgebra I', topicId: 'factoreo' }, // repetido: un solo tema
    { subject: 'Álgebra I', topicId: 'logaritmos' },
    { subject: 'Historia', topicId: 'factoreo' }, // mismo id, otra materia
  ]

  it('cuenta temas distintos, no filas', () => {
    expect(computeHistoryStats([], temas, 'Álgebra I', 'all').temasAReforzar).toBe(2)
  })

  it('no fusiona dos materias que comparten topic_id', () => {
    // `topic_id` se deriva del nombre del tema, así que la colisión entre
    // materias es posible y contarla como un solo tema subestima lo que falta.
    expect(computeHistoryStats([], temas, 'all', 'all').temasAReforzar).toBe(3)
  })

  it('ignora el filtro de modo: una confusión conceptual no es teórica ni práctica', () => {
    const conModo = computeHistoryStats([], temas, 'Álgebra I', 'teorico').temasAReforzar
    const sinModo = computeHistoryStats([], temas, 'Álgebra I', 'all').temasAReforzar
    expect(conModo).toBe(sinModo)
  })
})

describe('AK3 · la nota de tareas es el mejor intento de cada una', () => {
  it('3/10 y 9/10 de la misma tarea dan 9 (llegan como un solo mejor intento), y con otra tarea de 5/10 da 7', () => {
    const mejores = [
      { subject: 'Física', mode: 'practico' as const, correct: 9, graded: 10 },
      { subject: 'Física', mode: 'practico' as const, correct: 5, graded: 10 },
    ]
    expect(computeHistoryStats([], [], 'Física', 'all', mejores).notaDeTareas).toBe(7)
  })
})

describe('practicasPersonalesFiltradas · las prácticas de «Me preparo solo» en «Prácticas hechas»', () => {
  const personales = [{ subject: 'Álgebra I', attempts: 3 }, { subject: 'Física', attempts: 2 }]
  it('con todo, suma todas; con una materia, solo esa', () => {
    expect(practicasPersonalesFiltradas(personales, 'all', 'all')).toBe(5)
    expect(practicasPersonalesFiltradas(personales, 'Física', 'all')).toBe(2)
  })
  it('con un modo elegido no suman: no tienen modo', () => {
    expect(practicasPersonalesFiltradas(personales, 'all', 'teorico')).toBe(0)
    expect(practicasPersonalesFiltradas(personales, 'Física', 'practico')).toBe(0)
  })
})

describe('EQB40.1b · la nota de tareas del resumen puede ser parcial', () => {
  const mejor = (subject: string, porCorregir?: number) => ({ subject, mode: 'practico' as const, correct: 3, graded: 3, porCorregir })
  it('suma lo pendiente de las tareas que entran en el filtro', () => {
    expect(computeHistoryStats([], [], 'Lengua', 'all', [mejor('Lengua', 2), mejor('Lengua'), mejor('Otra', 5)]).porCorregir).toBe(2)
    expect(computeHistoryStats([], [], 'Lengua', 'all', [mejor('Lengua')])).not.toHaveProperty('porCorregir')
  })
})

describe('L8-0a · la tarea con todo sin corregir', () => {
  const mejores = [
    { subject: 'Lengua', mode: 'practico' as const, correct: 4, graded: 5 },
    { subject: 'Lengua', mode: 'teorico' as const, correct: 0, graded: 0, porCorregir: 3 },
  ]

  it('suma lo pendiente sin mover la nota', () => {
    expect(computeHistoryStats([], [], 'Lengua', 'all', mejores)).toMatchObject({ porCorregir: 3, notaDeTareas: 8 })
  })
  it('sigue los filtros de materia y de modo', () => {
    expect(computeHistoryStats([], [], 'Lengua', 'practico', mejores).porCorregir).toBeUndefined()
    expect(computeHistoryStats([], [], 'Historia', 'all', mejores).porCorregir).toBeUndefined()
  })
})
