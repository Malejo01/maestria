import { beforeEach, describe, expect, it, vi } from 'vitest'
import { sql } from '@/lib/db'
import { aulasDelAlumno } from './aulas-del-alumno-server'

vi.mock('@/lib/db', () => ({ sql: vi.fn() }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (filas: unknown[]) => filas }))

const alumno = { id: 'alu-1', role: 'ALUMNO' as const, isGuest: false, displayName: 'Ana', email: null }

const aula = {
  id: 1, name: '3° A', status: 'active', teacher_program_id: 9, joined_at: '2026-11-01T00:00:00Z',
  subject_name: 'Lengua', nivel: 'Secundario', grado: '3°', icon_name: 'book-open', color_name: 'teal',
  units: [], practica_temas: null, pedagogy_profile: null, teacher_name: 'Irina',
}
const tarea = (extra: Record<string, unknown>) => ({
  id: 10, classroom_id: 1, teacher_quiz_id: 5, opens_at: null, due_at: null, max_attempts: null,
  created_at: '2026-11-02T00:00:00Z', title: 'Tarea', mode: 'practico', question_count: 5, tipo: 'tarea',
  solo_user_id: null, solo_invitacion_id: null, attempts_used: 1, best_score: 80, ...extra,
})

beforeEach(() => vi.mocked(sql).mockReset())

describe('AM8 · las aulas del alumno, leídas en el servidor', () => {
  it('sin aulas devuelve la lista vacía y quién mira (CD1)', async () => {
    vi.mocked(sql).mockResolvedValueOnce([] as never)
    expect(await aulasDelAlumno(alumno)).toEqual({ classrooms: [], viewer: { id: alumno.id, isGuest: alumno.isGuest, displayName: alumno.displayName } })
  })

  it('una tarea que es sólo de otro alumno no la ve; las del grupo y las suyas, sí', async () => {
    vi.mocked(sql)
      .mockResolvedValueOnce([aula] as never)
      .mockResolvedValueOnce([
        tarea({ id: 10 }),
        tarea({ id: 11, solo_user_id: 'otro' }),
        tarea({ id: 12, solo_user_id: 'alu-1' }),
      ] as never)
    const r = await aulasDelAlumno(alumno)
    const ids = (r.classrooms[0] as { assignments: { id: number }[] }).assignments.map((a) => a.id)
    expect(ids).toEqual([10, 12])
  })

  it('un diagnóstico no manda la nota; una tarea sí', async () => {
    vi.mocked(sql)
      .mockResolvedValueOnce([aula] as never)
      .mockResolvedValueOnce([tarea({ id: 10, tipo: 'diagnostico', best_score: 70 }), tarea({ id: 11, best_score: 80 })] as never)
    const r = await aulasDelAlumno(alumno)
    const [diag, comun] = (r.classrooms[0] as { assignments: { tipo: string; bestScore: number | null }[] }).assignments
    expect(diag).toMatchObject({ tipo: 'diagnostico', bestScore: null })
    expect(comun).toMatchObject({ tipo: 'tarea', bestScore: 80 })
  })

  it('AU6c · el último intento sale de la fila del propio alumno; en un diagnóstico o sin intentos, null', async () => {
    vi.mocked(sql)
      .mockResolvedValueOnce([aula] as never)
      .mockResolvedValueOnce([
        tarea({ id: 10, ultimo_intento_id: 77 }),
        tarea({ id: 11, tipo: 'diagnostico', ultimo_intento_id: 78 }),
        tarea({ id: 12, attempts_used: 0, best_score: null, ultimo_intento_id: null }),
      ] as never)
    const r = await aulasDelAlumno(alumno)
    const a = (r.classrooms[0] as { assignments: { ultimoIntentoId: string | null }[] }).assignments
    expect(a.map((x) => x.ultimoIntentoId)).toEqual(['77', null, null])
    // La consulta cruza los intentos con el viewer: nunca los de otro.
    const consulta = String((vi.mocked(sql).mock.calls[1][0] as unknown as string[]).join('?'))
    expect(consulta).toContain('att.user_id =')
  })

  it('devuelve quién mira', async () => {
    vi.mocked(sql).mockResolvedValueOnce([aula] as never).mockResolvedValueOnce([] as never)
    const r = await aulasDelAlumno(alumno)
    expect(r).toMatchObject({ viewer: { isGuest: false, displayName: 'Ana' } })
  })
})

describe('EQD4.1 · el original que quedó marcado y se volvió a mandar', () => {
  it('en Mis tareas va sin «(versión anterior)»', async () => {
    vi.mocked(sql).mockResolvedValueOnce([aula] as never).mockResolvedValueOnce([tarea({ title: 'Fracciones (versión anterior)' })] as never)
    const r = await aulasDelAlumno(alumno)
    expect((r.classrooms[0] as { assignments: { title: string }[] }).assignments[0].title).toBe('Fracciones')
  })
})

describe('EQB36.1 · intentos sin nada calificado', () => {
  it('no cuentan para la mejor nota y la tarea queda marcada', async () => {
    vi.mocked(sql)
      .mockResolvedValueOnce([aula] as never)
      .mockResolvedValueOnce([tarea({ id: 10, best_score: null, sin_nada_calificado: true }), tarea({ id: 11 }), tarea({ id: 12, tipo: 'diagnostico', sin_nada_calificado: true })] as never)
    const r = await aulasDelAlumno(alumno)
    const [pendiente, comun, diag] = (r.classrooms[0] as { assignments: { sinCalificar?: boolean }[] }).assignments
    expect(pendiente.sinCalificar).toBe(true)
    expect(comun.sinCalificar).toBeUndefined()
    expect(diag.sinCalificar).toBeUndefined()
    const consulta = vi.mocked(sql).mock.calls[1][0] as unknown as TemplateStringsArray
    expect(consulta.join('?')).toContain('MAX(att.score) FILTER (WHERE att.total_questions > COALESCE(att.ungraded_answers, 0))')
  })
})

describe('EQB39.2 · la tarea con algo pendiente', () => {
  it('manda cuántas faltan solo si hay nota a la vista', async () => {
    vi.mocked(sql)
      .mockResolvedValueOnce([aula] as never)
      .mockResolvedValueOnce([
        tarea({ id: 10, por_corregir: 2 }),
        tarea({ id: 11, por_corregir: 0 }),
        tarea({ id: 12, por_corregir: 2, best_score: null, sin_nada_calificado: true }),
        tarea({ id: 13, por_corregir: 2, tipo: 'diagnostico' }),
      ] as never)
    const r = await aulasDelAlumno(alumno)
    const tareas = (r.classrooms[0] as { assignments: { porCorregir?: number }[] }).assignments
    expect(tareas.map((a) => a.porCorregir)).toEqual([2, undefined, undefined, undefined])
  })
})

describe('EQB40.1 · con un intento completo que no se puede superar, la tarjeta no dice que falta', () => {
  it('solo cuando lo pendiente puede cambiar la mejor nota', async () => {
    vi.mocked(sql)
      .mockResolvedValueOnce([aula] as never)
      .mockResolvedValueOnce([
        tarea({ id: 10, por_corregir: 2, mejor_completo: '10.00', tope_pendiente: '10' }),
        tarea({ id: 11, por_corregir: 2, mejor_completo: '6.00', tope_pendiente: '8' }),
      ] as never)
    const r = await aulasDelAlumno(alumno)
    expect((r.classrooms[0] as { assignments: { porCorregir?: number }[] }).assignments.map((a) => a.porCorregir)).toEqual([undefined, 2])
  })
})

describe('EQB40.3 · quién la sacó y en qué modalidad da clases', () => {
  const sacada = { ...aula, member_status: 'removed', teacher_modalidad: 'curso' }

  it('sin ningún grupo activo y con uno del que la sacaron: lo dice, sin leer sus tareas', async () => {
    vi.mocked(sql).mockResolvedValueOnce([sacada] as never)
    expect(await aulasDelAlumno(alumno)).toEqual({ classrooms: [], viewer: { id: alumno.id, isGuest: false, displayName: 'Ana' }, sacada: { modalidad: 'curso' } })
    expect(vi.mocked(sql)).toHaveBeenCalledTimes(1)
  })

  it('con otro grupo activo, del que la sacaron no aparece ni se menciona', async () => {
    vi.mocked(sql).mockResolvedValueOnce([{ ...sacada, id: 2 }, { ...aula, member_status: 'active' }] as never).mockResolvedValueOnce([] as never)
    const r = await aulasDelAlumno(alumno)
    expect(r.classrooms.map((c) => (c as { id: number }).id)).toEqual([1])
    expect(r).not.toHaveProperty('sacada')
    // Las tareas se piden solo de los grupos en los que sigue.
    expect(vi.mocked(sql).mock.calls[1]).toContainEqual([1])
  })

  it('la modalidad particular también viaja', async () => {
    vi.mocked(sql).mockResolvedValueOnce([{ ...aula, teacher_modalidad: 'particular' }] as never).mockResolvedValueOnce([] as never)
    expect((await aulasDelAlumno(alumno)).classrooms[0]).toMatchObject({ modalidadDocente: 'particular' })
  })
})

describe('EQC13.2 · quien ya no está en ningún grupo', () => {
  it('con intentos en tareas de un grupo lo dice', async () => {
    vi.mocked(sql).mockResolvedValueOnce([] as never).mockResolvedValueOnce([{ hay: true }] as never)
    expect(((await aulasDelAlumno(alumno)) as { salio?: boolean }).salio).toBe(true)
  })

  it('sin intentos, o si no se puede leer, queda como antes', async () => {
    vi.mocked(sql).mockResolvedValueOnce([] as never).mockResolvedValueOnce([{ hay: false }] as never)
    expect(await aulasDelAlumno(alumno)).not.toHaveProperty('salio')
    vi.mocked(sql).mockReset()
    vi.mocked(sql).mockResolvedValueOnce([] as never).mockRejectedValueOnce(new Error('x'))
    expect(await aulasDelAlumno(alumno)).not.toHaveProperty('salio')
  })

  it('cuentan también los de una tarea que se quitó; los de práctica no tienen ni asignación ni número', async () => {
    vi.mocked(sql).mockResolvedValueOnce([] as never).mockResolvedValueOnce([{ hay: true }] as never)
    await aulasDelAlumno(alumno)
    const consulta = (vi.mocked(sql).mock.calls[1][0] as unknown as TemplateStringsArray).join('?').replace(/\s+/g, ' ')
    expect(consulta).toContain('user_id = ? AND (assignment_id IS NOT NULL OR attempt_number IS NOT NULL)')
  })

  it('con grupos no se pregunta nada de más', async () => {
    vi.mocked(sql).mockResolvedValueOnce([aula] as never).mockResolvedValueOnce([] as never)
    expect(await aulasDelAlumno(alumno)).not.toHaveProperty('salio')
    expect(sql).toHaveBeenCalledTimes(2)
  })
})
