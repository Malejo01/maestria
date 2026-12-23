import { describe, expect, it } from 'vitest'
import { agruparPorPregunta, valoracionDeLaIa } from './cortas-revisadas'

describe('CE3 · agrupar las cortas por pregunta', () => {
  it('tres alumnos en la misma pregunta: un grupo con tres respuestas, en orden', () => {
    const c = (alumno: string, consigna = '¿Qué es una proporción?', tarea = 'T1', assignmentId = 1) => ({ alumno, consigna, tarea, assignmentId })
    const g = agruparPorPregunta([c('Ana'), c('Bruno'), c('Carla'), c('Ana', 'Otra', 'T1'), c('Bruno', '¿Qué es una proporción?', 'T2', 2)])
    expect(g.map((x) => x.respuestas.map((r) => r.alumno))).toEqual([['Ana', 'Bruno', 'Carla'], ['Ana'], ['Bruno']])
  })
  it('mismo título y misma consigna en tareas distintas (otro assignmentId): grupos separados', () => {
    const x = { consigna: 'Igual', tarea: 'Tarea 1' }
    const g = agruparPorPregunta([{ ...x, assignmentId: 1 }, { ...x, assignmentId: 2 }])
    expect(g).toHaveLength(2)
  })
  it('espacios de más no separan la misma pregunta', () => {
    const g = agruparPorPregunta([{ consigna: 'Explicá  esto\n', tarea: 'T', assignmentId: 1 }, { consigna: 'Explicá esto', tarea: 'T', assignmentId: 1 }])
    expect(g).toHaveLength(1)
  })
})

describe('CE3 · lo que propuso la IA', () => {
  it('la dio por buena → bien; por mala → mal; sin dato → nada', () => {
    expect(valoracionDeLaIa({ isCorrect: true })).toBe('bien')
    expect(valoracionDeLaIa({ isCorrect: false })).toBe('mal')
    expect(valoracionDeLaIa(null)).toBeNull()
  })
})
