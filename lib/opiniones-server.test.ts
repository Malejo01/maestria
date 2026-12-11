import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { guardarOpinion, hayEncuestaPendiente } from './opiniones-server'

const AHORA = new Date('2026-12-11T15:00:00Z')
const cerrar = (momento: 'segunda_practica' | 'post_examen') => ({ momento, cerrada: true, puntaje: null, recomendaria: null, comentario: null })
const insertos = () => sqlMock.mock.calls.filter((c) => (c[0] as TemplateStringsArray).join('?').includes('INSERT INTO opiniones_materia'))
beforeEach(() => {
  sqlMock.mockReset()
})

describe('BR4b · el servidor comprueba el momento', () => {
  it('segunda práctica con 0 o 1 prácticas: no corresponde, ni respuesta ni cierre, y no inserta', async () => {
    for (const n of [0, 1]) {
      sqlMock.mockReset()
      sqlMock.mockResolvedValueOnce([{ '?column?': 1 }]).mockResolvedValueOnce([{ n }])
      expect(await guardarOpinion('u1', 7, cerrar('segunda_practica'), AHORA)).toBe('no_corresponde')
      expect(insertos()).toHaveLength(0)
    }
  })
  it('post examen antes de la fecha (o sin fecha): no corresponde', async () => {
    sqlMock.mockResolvedValueOnce([{ x: 1 }]).mockResolvedValueOnce([{ fecha_examen: '2026-12-20' }])
    expect(await guardarOpinion('u1', 7, cerrar('post_examen'), AHORA)).toBe('no_corresponde')
    sqlMock.mockResolvedValueOnce([{ x: 1 }]).mockResolvedValueOnce([{ fecha_examen: null }])
    expect(await guardarOpinion('u1', 7, cerrar('post_examen'), AHORA)).toBe('no_corresponde')
    expect(insertos()).toHaveLength(0)
  })
  it('con 2 prácticas, guarda', async () => {
    sqlMock.mockResolvedValueOnce([{ x: 1 }]).mockResolvedValueOnce([{ n: 2 }]).mockResolvedValueOnce([{ id: 1 }])
    expect(await guardarOpinion('u1', 7, cerrar('segunda_practica'), AHORA)).toBe('ok')
    expect(insertos()).toHaveLength(1)
  })
  it('con el examen vencido, la encuesta está pendiente', async () => {
    sqlMock.mockResolvedValueOnce([{ x: 1 }]).mockResolvedValueOnce([]).mockResolvedValueOnce([{ fecha_examen: '2026-12-01' }])
    expect(await hayEncuestaPendiente('u1', 7, 'post_examen', AHORA)).toBe(true)
  })
})
