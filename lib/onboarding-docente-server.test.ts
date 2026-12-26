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

describe('«Tus primeros pasos» · el alumno invitado cuenta para el paso 2 (AM7c)', () => {
  const conGrupo = (fila: Record<string, number>) =>
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      consultas.push(q)
      if (q.includes('FROM classrooms c')) return [{ id: 1, tareas_mandadas: 0, intentos: 0, ...fila }]
      if (q.includes('FROM teacher_quizzes q')) return [{ total: 0 }]
      return []
    })

  it('la consulta de grupos cuenta también las invitaciones', async () => {
    await leerOnboardingDocente('doc')
    expect(consultas.find((q) => q.includes('FROM classrooms c'))).toContain('FROM classroom_invitations')
  })

  it('una alumna invitada que todavía no entró tilda el paso 2', async () => {
    conGrupo({ alumnos: 0, invitados: 1 })
    expect((await leerOnboardingDocente('doc')).hechos.alumno).toBe(true)
  })

  it('sin miembros ni invitaciones, el paso 2 sigue sin hacer', async () => {
    conGrupo({ alumnos: 0, invitados: 0 })
    expect((await leerOnboardingDocente('doc')).hechos.alumno).toBe(false)
  })
})

describe('EQB29.2 · el curso creado tilda el paso 2 solo en modalidad curso', () => {
  it.each([
    ['curso', true],
    ['particular', false],
  ])('%s con un curso vacío', async (modalidad, hecho) => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      if (q.includes('AS modalidad')) return [{ modalidad }]
      if (q.includes('FROM classrooms c')) return [{ id: 1, alumnos: 0, invitados: 0, tareas_mandadas: 0, intentos: 0 }]
      if (q.includes('FROM teacher_quizzes q')) return [{ total: 0 }]
      return []
    })
    expect((await leerOnboardingDocente('doc')).hechos.alumno).toBe(hecho)
  })
})
