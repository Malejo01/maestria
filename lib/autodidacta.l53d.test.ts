import { describe, expect, it } from 'vitest'
import { ultimaPractica } from './autodidacta'
import { AUTODIDACTA } from './textos'

/** L53 (C655) · El último resultado de práctica de la materia. Datos ficticios. */
const fila = (tipo: 'diagnostico' | 'practica' | 'simulacro', correctas: number[], totales: number[], creado_el?: string) => ({
  tipo,
  por_tema: correctas.map((c, i) => ({ tema: `T${i}`, correctas: c, total: totales[i] })),
  creado_el,
})

describe('ultimaPractica', () => {
  it('suma los temas del último y trae su fecha', () => {
    expect(ultimaPractica([fila('practica', [1], [10]), fila('practica', [3, 2], [6, 4], '2026-12-29T15:00:00Z')])).toEqual({ correctas: 5, total: 10, fecha: '2026-12-29T15:00:00.000Z' })
  })
  it('el diagnóstico no es una práctica; el simulacro sí', () => {
    expect(ultimaPractica([fila('diagnostico', [4], [8])])).toBeNull()
    expect(ultimaPractica([fila('simulacro', [7], [10]), fila('diagnostico', [4], [8])])).toMatchObject({ correctas: 7, total: 10, fecha: null })
  })
  it('una fila sin temas se saltea, y sin nada es null', () => {
    expect(ultimaPractica([fila('practica', [5], [10]), fila('practica', [], [])])).toMatchObject({ correctas: 5, total: 10 })
    expect(ultimaPractica([])).toBeNull()
  })
  it('el texto, con la fecha y sin ella', () => {
    expect(AUTODIDACTA.ultimaPractica(5, 10, '29/12')).toBe('Última práctica: 5 de 10 · 29/12')
    expect(AUTODIDACTA.ultimaPractica(5, 10, null)).toBe('Última práctica: 5 de 10')
  })
})
