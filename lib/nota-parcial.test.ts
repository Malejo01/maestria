import { describe, expect, it } from 'vitest'
import { pendientesDeFila, pendientesDelInforme, pendientesQueCambian } from './nota-parcial'

/** EQB40.1 · Solo es parcial la nota que todavía puede cambiar. */
const i = (correctas: number, calificadas: number, sinCalificar = 0) => ({ correctas, calificadas, sinCalificar })

describe('pendientesQueCambian', () => {
  it('sin un intento completo, todo lo pendiente cuenta', () => {
    expect(pendientesQueCambian([i(3, 3, 2)])).toBe(2)
    expect(pendientesQueCambian([i(3, 3, 2), i(1, 4, 1)])).toBe(3)
  })
  it('con un completo de 10, nada', () => {
    expect(pendientesQueCambian([i(5, 5), i(1, 3, 2)])).toBe(0)
  })
  it('con un completo que ningún pendiente puede superar, nada; si alguno puede, sí', () => {
    expect(pendientesQueCambian([i(4, 5), i(1, 3, 2)])).toBe(0) // tope 3/5
    expect(pendientesQueCambian([i(3, 5), i(2, 3, 2)])).toBe(2) // tope 4/5
  })
  it('de la fila de la consulta, con la nota guardada a dos decimales', () => {
    expect(pendientesDeFila({ mejor_completo: '6.67', tope_pendiente: '6.6666666', sin_calificar: 1 })).toBe(0)
    expect(pendientesDeFila({ mejor_completo: '6.00', tope_pendiente: '8', sin_calificar: '2' })).toBe(2)
    expect(pendientesDeFila({ mejor_completo: null, tope_pendiente: 10, sin_calificar: 2 })).toBe(2)
    expect(pendientesDeFila({})).toBe(0)
  })
})

describe('pendientesDelInforme', () => {
  const alumnos = [{ porCorregirPorTarea: { '1': 2, '2': 4, '3': 8 } }, {}]
  const tareas = [{ id: 1 }, { id: 2, individual: true }, { id: 3, tipo: 'diagnostico' }]
  it('en curso solo las del grupo; a la particular también las sueltas; nunca diagnósticos', () => {
    expect(pendientesDelInforme(alumnos, tareas, false)).toBe(2)
    expect(pendientesDelInforme(alumnos, tareas, true)).toBe(6)
  })
})
