import { describe, expect, it } from 'vitest'
import { estadoDelPlan, type DatosDelPlan } from './planes'

/** L59 (K10) · El plan vencido de una particular vence también con un solo grupo: el curso gratis de 35 no es suyo. */
const vencida = (extra: Partial<DatosDelPlan>): DatosDelPlan => ({
  nivel: 1,
  venceEl: '2026-12-01T00:00:00Z',
  pruebaIniciadaEl: null,
  esExento: false,
  ahora: new Date('2026-12-29T12:00:00Z'),
  alumnosActuales: 4,
  lugares: { particulares: 0, cursos: [4] },
  ...extra,
})

describe('K10 · plan vencido con un solo grupo', () => {
  it('particular con 4 alumnos en un grupo: vencido', () => {
    expect(estadoDelPlan(vencida({ modalidad: 'particular' }), {})).toBe('vencido')
  })
  it('particular que entra en el gratis (2): gratis', () => {
    expect(estadoDelPlan(vencida({ modalidad: 'particular', alumnosActuales: 2, lugares: { particulares: 0, cursos: [2] } }), {})).toBe('gratis')
  })
  it.each(['curso', null] as const)('con modalidad %s sigue la regla del curso', (modalidad) => {
    expect(estadoDelPlan(vencida({ modalidad }), {})).toBe('gratis')
  })
})
