import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/classrooms-server', () => ({ createUniqueJoinCode: vi.fn() }))

import { leerOnboardingDocente } from './onboarding-docente-server'

const consulta = (fragmento: string) =>
  sqlMock.mock.calls.map(([p]) => (p as TemplateStringsArray).join('?')).find((q) => q.includes(fragmento)) ?? ''

beforeEach(() => {
  vi.clearAllMocks()
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('FROM teacher_programs') && q.includes('SELECT id, units')) return [{ id: 1, units: [{ topics: [{}, {}] }] }]
    return []
  })
})

describe('leerOnboardingDocente · la materia de ejemplo (AM7b)', () => {
  it('la materia de ejemplo cuenta para el paso 1: la consulta no la excluye, pero sí la personal', async () => {
    const estado = await leerOnboardingDocente('docente')
    const q = consulta('SELECT id, units')
    expect(q).toContain("'personal'")
    expect(q).not.toMatch(/->> 'ejemplo'/)
    expect(estado.hechos.temario).toBe(true)
  })

  it('no arrastra a los pasos 2 a 5: grupos y cuestionarios de ejemplo siguen afuera', async () => {
    const estado = await leerOnboardingDocente('docente')
    expect(consulta('FROM classrooms c')).toContain("'ejemplo'")
    expect(consulta('FROM teacher_quizzes q')).toContain("'ejemplo'")
    expect(estado.hechos).toMatchObject({ alumno: false, cuestionario: false, asignar: false, ficha: false })
  })
})
