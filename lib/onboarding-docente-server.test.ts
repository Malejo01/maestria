import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/classrooms-server', () => ({ createUniqueJoinCode: vi.fn() }))

import { leerOnboardingDocente } from './onboarding-docente-server'

const consultas: string[] = []

beforeEach(() => {
  vi.clearAllMocks()
  consultas.length = 0
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    consultas.push(q)
    if (q.includes('FROM teacher_programs') && q.includes('units')) return []
    if (q.includes('FROM classrooms c')) return []
    if (q.includes('FROM teacher_quizzes q')) return [{ total: 0 }]
    return []
  })
})

describe('«Tus primeros pasos» · paso 3 (AM5)', () => {
  it('la cuenta de tareas aprobadas deja afuera los borradores (y anda sin la 058: to_jsonb da NULL)', async () => {
    await leerOnboardingDocente('doc')
    const cuenta = consultas.find((q) => q.includes('FROM teacher_quizzes q'))!
    expect(cuenta).toContain("COALESCE((to_jsonb(q) ->> 'borrador')::boolean, false) = false")
  })
})
