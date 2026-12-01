import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * AK (QA) · Un diagnóstico no devuelve su nota al alumno por NINGUNA ruta.
 * `/api/student/classrooms` lee `MAX(att.score)` y lo manda como `bestScore`:
 * en una asignación de tipo diagnóstico ese número no debe salir.
 */
const { sqlMock, getViewer, filas } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  getViewer: vi.fn(),
  filas: { tareas: [] as Record<string, unknown>[] },
}))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { GET } from './route'

const aula = {
  id: 1, name: 'Física', status: 'active', teacher_program_id: 31, joined_at: '2026-11-01T00:00:00Z',
  subject_name: 'Física', nivel: 'Secundario', grado: '3er Año', icon_name: 'book-open', color_name: 'teal',
  units: [{ id: 'u1' }], pedagogy_profile: null, teacher_name: 'Docente Prueba AE',
}

const tarea = (id: number, tipo: string | null, bestScore: number | null) => ({
  id, classroom_id: 1, teacher_quiz_id: 100 + id, opens_at: null, due_at: null, max_attempts: 2,
  created_at: '2026-11-02T00:00:00Z', title: `Tarea ${id}`, mode: 'practico', question_count: 5, tipo,
  solo_user_id: null, solo_invitacion_id: null, attempts_used: 1, best_score: bestScore,
})

beforeEach(() => {
  vi.clearAllMocks()
  getViewer.mockResolvedValue({ id: 'alumno-1', isGuest: false, displayName: 'Alumno Prueba' })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const t = partes.join('?')
    if (t.includes('FROM classroom_members m') && t.includes('JOIN classrooms c')) return [aula]
    if (t.includes('FROM classroom_assignments a') && t.includes('JOIN teacher_quizzes q')) return filas.tareas
    return []
  })
})

const pedir = async () => (await (await GET()).json()).classrooms[0].assignments as { id: number; bestScore: number | null; attemptsUsed: number }[]

describe('el alumno no recibe la nota de un diagnóstico por /api/student/classrooms', () => {
  it('un diagnóstico con intento: bestScore no sale (null o ausente), pero los intentos usados sí', async () => {
    filas.tareas = [tarea(1, 'diagnostico', 8.5)]
    const [a] = await pedir()
    expect(a.bestScore ?? null).toBeNull()
    expect(a.attemptsUsed).toBe(1)
  })

  it('una tarea común conserva su mejor nota', async () => {
    filas.tareas = [tarea(2, 'tarea', 7)]
    expect((await pedir())[0].bestScore).toBe(7)
  })

  it('sin la migración 027 (tipo NULL) se trata como tarea: conserva la nota', async () => {
    filas.tareas = [tarea(3, null, 6)]
    expect((await pedir())[0].bestScore).toBe(6)
  })

  it('mezcladas: sólo el diagnóstico pierde la nota', async () => {
    filas.tareas = [tarea(1, 'diagnostico', 9), tarea(2, 'tarea', 4)]
    const r = await pedir()
    expect(r.find((x) => x.id === 1)!.bestScore ?? null).toBeNull()
    expect(r.find((x) => x.id === 2)!.bestScore).toBe(4)
  })

  it('el cuerpo entero del diagnóstico no contiene el puntaje en ningún campo', async () => {
    filas.tareas = [tarea(1, 'diagnostico', 8.5)]
    const [a] = await pedir()
    expect(JSON.stringify(a)).not.toContain('8.5')
  })
})
