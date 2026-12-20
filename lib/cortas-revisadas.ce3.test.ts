import { describe, expect, it } from 'vitest'
import { agruparPorPregunta, valoracionDeLaIa } from './cortas-revisadas'

describe('CE3 · agrupar las cortas por pregunta', () => {
  it('tres alumnos en la misma pregunta: un grupo con tres respuestas, en orden', () => {
    const c = (alumno: string, consigna = '¿Qué es una proporción?', tarea = 'T1') => ({ alumno, consigna, tarea })
    const g = agruparPorPregunta([c('Ana'), c('Bruno'), c('Carla'), c('Ana', 'Otra', 'T1'), c('Bruno', '¿Qué es una proporción?', 'T2')])
    expect(g.map((x) => x.respuestas.map((r) => r.alumno))).toEqual([['Ana', 'Bruno', 'Carla'], ['Ana'], ['Bruno']])
  })
  it('espacios de más no separan la misma pregunta', () => {
    const g = agruparPorPregunta([{ consigna: 'Explicá  esto\n', tarea: 'T' }, { consigna: 'Explicá esto', tarea: 'T' }])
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
