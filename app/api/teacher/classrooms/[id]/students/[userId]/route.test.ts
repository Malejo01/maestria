import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS499 · GET y PATCH /api/teacher/classrooms/[id]/students/[userId]. La ficha de un alumno solo la ve la dueña del
 * grupo y solo si el alumno es miembro activo de ESE grupo; todas las consultas van acotadas por el grupo.
 */
const { getTeacherViewer, getOwnedClassroom, marcarTemaDelAlumno, practicasExtraDelGrupo, leerErroresDelAlumno, temasAReforzar, consultas, base, captureRouteFailure } =
  vi.hoisted(() => ({
    getTeacherViewer: vi.fn(),
    getOwnedClassroom: vi.fn(),
    marcarTemaDelAlumno: vi.fn(),
    practicasExtraDelGrupo: vi.fn(),
    leerErroresDelAlumno: vi.fn(),
    temasAReforzar: vi.fn(),
    captureRouteFailure: vi.fn(),
    consultas: [] as { texto: string; valores: unknown[] }[],
    base: { miembro: true, falla: false, intentos: [] as Record<string, unknown>[] },
  }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/classrooms-server', () => ({ getOwnedClassroom }))
vi.mock('@/lib/a-reforzar-server', () => ({ marcarTemaDelAlumno }))
vi.mock('@/lib/practica-extra-server', () => ({ practicasExtraDelGrupo }))
vi.mock('@/lib/errores-del-alumno-server', () => ({ leerErroresDelAlumno }))
vi.mock('@/lib/a-reforzar-alumno-server', () => ({ temasAReforzar }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))
vi.mock('@/lib/db', () => ({
  sql: async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = textoDeConsulta(partes, valores).replace(/\s+/g, ' ').trim()
    consultas.push({ texto, valores: sinFragmentos(valores) })
    if (base.falla) throw new Error('base caída')
    if (texto.includes('FROM classroom_members')) return base.miembro ? [{ id: 9, user_id: 'alumno-1', display_name: 'Beto', is_verified: true, joined_at: '2026-01-01' }] : []
    if (texto.includes('q.title AS assignment_title')) return base.intentos
    return []
  },
}))

import { sinFragmentos, textoDeConsulta } from '@/tests/ayudas/texto-de-consulta'
import { GET, PATCH } from './route'

const params = (id: string, userId: string) => ({ params: Promise.resolve({ id, userId }) })
const patch = (cuerpo: unknown) => new Request('http://x', { method: 'PATCH', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) })
const get = () => new Request('http://x')

beforeEach(() => {
  vi.clearAllMocks()
  consultas.length = 0
  base.miembro = true
  base.falla = false
  base.intentos = []
  getTeacherViewer.mockResolvedValue({ id: 'doc-1' })
  getOwnedClassroom.mockResolvedValue({ id: 4, subject_name: 'Matemática' })
  practicasExtraDelGrupo.mockResolvedValue(new Map())
  leerErroresDelAlumno.mockResolvedValue([])
  temasAReforzar.mockResolvedValue([])
  marcarTemaDelAlumno.mockResolvedValue(true)
})

describe('LS499 · GET /api/teacher/classrooms/[id]/students/[userId]', () => {
  it('sin ser docente: 403 sin consultar', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await GET(get(), params('4', 'alumno-1'))).status).toBe(403)
    expect(consultas).toEqual([])
  })

  it('id de grupo inválido o alumno vacío: 400', async () => {
    expect((await GET(get(), params('x', 'alumno-1'))).status).toBe(400)
    expect((await GET(get(), params('4', '  '))).status).toBe(400)
    expect(getOwnedClassroom).not.toHaveBeenCalled()
  })

  it('un grupo de otra docente: 404 y no se lee nada del alumno', async () => {
    getOwnedClassroom.mockResolvedValue(null)
    const res = await GET(get(), params('4', 'alumno-1'))
    expect(res.status).toBe(404)
    expect(getOwnedClassroom).toHaveBeenCalledWith(4, 'doc-1')
    expect(consultas).toEqual([])
    expect(practicasExtraDelGrupo).not.toHaveBeenCalled()
    expect(leerErroresDelAlumno).not.toHaveBeenCalled()
    expect(temasAReforzar).not.toHaveBeenCalled()
  })

  it('un alumno que no está en el grupo (de otra docente o de otro grupo): 404 sin intentos, temas ni apuntes', async () => {
    base.miembro = false
    const res = await GET(get(), params('4', 'alumno-de-otra'))
    expect(res.status).toBe(404)
    expect(consultas).toHaveLength(1)
    expect(consultas[0].valores).toEqual([4, 'alumno-de-otra'])
    expect(practicasExtraDelGrupo).not.toHaveBeenCalled()
    expect(leerErroresDelAlumno).not.toHaveBeenCalled()
    expect(temasAReforzar).not.toHaveBeenCalled()
  })

  it('camino feliz: la ficha dentro del grupo, con cada consulta acotada por el grupo', async () => {
    const res = await GET(get(), params('4', 'alumno-1'))
    expect(res.status).toBe(200)
    const cuerpo = await res.json()
    expect(cuerpo.student).toMatchObject({ userId: 'alumno-1', displayName: 'Beto' })
    expect(cuerpo.attempts).toEqual([])
    const deIntentos = consultas.filter((q) => q.texto.includes('quiz_attempts'))
    expect(deIntentos).toHaveLength(2)
    for (const q of deIntentos) expect(q.valores).toEqual([4, 'alumno-1'])
    expect(leerErroresDelAlumno).toHaveBeenCalledWith(expect.objectContaining({ userId: 'alumno-1', docenteId: 'doc-1', classroomId: 4 }))
  })

  it('la base falla: 500 y se informa', async () => {
    base.falla = true
    expect((await GET(get(), params('4', 'alumno-1'))).status).toBe(500)
    expect(captureRouteFailure).toHaveBeenCalledOnce()
  })
})

describe('LS499 · PATCH /api/teacher/classrooms/[id]/students/[userId]', () => {
  const cuerpo = { misconceptionId: 2, superado: true }

  it('sin ser docente: 403 sin consultar', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await PATCH(patch(cuerpo), params('4', 'alumno-1'))).status).toBe(403)
    expect(marcarTemaDelAlumno).not.toHaveBeenCalled()
  })

  it('cuerpo ilegible, sin booleano o con ids inválidos: 400', async () => {
    for (const c of ['no es json', {}, { misconceptionId: 2 }, { misconceptionId: 2, superado: 'si' }, { misconceptionId: 0, superado: true }]) {
      expect((await PATCH(patch(c), params('4', 'alumno-1'))).status).toBe(400)
    }
    expect((await PATCH(patch(cuerpo), params('x', 'alumno-1'))).status).toBe(400)
    expect(marcarTemaDelAlumno).not.toHaveBeenCalled()
  })

  it('un grupo ajeno: 404; un alumno fuera del grupo: 404; en ambos no se marca nada', async () => {
    getOwnedClassroom.mockResolvedValue(null)
    expect((await PATCH(patch(cuerpo), params('4', 'alumno-1'))).status).toBe(404)
    getOwnedClassroom.mockResolvedValue({ id: 4, subject_name: 'Matemática' })
    base.miembro = false
    expect((await PATCH(patch(cuerpo), params('4', 'alumno-1'))).status).toBe(404)
    expect(marcarTemaDelAlumno).not.toHaveBeenCalled()
  })

  it('un tema que no es de ese alumno: 404', async () => {
    marcarTemaDelAlumno.mockResolvedValue(false)
    expect((await PATCH(patch(cuerpo), params('4', 'alumno-1'))).status).toBe(404)
  })

  it('camino feliz: marca el tema del alumno con el id de la docente y la materia del grupo', async () => {
    const res = await PATCH(patch(cuerpo), params('4', 'alumno-1'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(marcarTemaDelAlumno).toHaveBeenCalledWith('alumno-1', 2, true, 'doc-1', 'Matemática')
  })

  it('la base falla: 500 y se informa', async () => {
    marcarTemaDelAlumno.mockRejectedValue(new Error('x'))
    expect((await PATCH(patch(cuerpo), params('4', 'alumno-1'))).status).toBe(500)
    expect(captureRouteFailure).toHaveBeenCalledOnce()
  })
})

describe('EQB36.1 · la precisión por tema de la ficha', () => {
  it('las respuestas sin calificar no cuentan como error', async () => {
    await GET(get(), params('4', 'alumno-1'))
    const temas = consultas.find((c) => c.texto.includes('GROUP BY ans.topic_name'))!.texto
    expect(temas).toContain('COUNT(ans.is_correct)::int AS total')
    expect(temas).toContain('HAVING COUNT(ans.is_correct) > 0')
  })
})

describe('EQB36.1b · un intento sin nada calificado en la ficha', () => {
  it('va sin nota y marcado; el calificado, como siempre', async () => {
    const fila = { id: 1, subject: 'M', mode: 'practico', score: '0.00', passed: false, total_questions: 3, correct_answers: 0, ungraded_answers: 3, completed_at: '2026-12-01', assignment_id: 5 }
    base.intentos = [fila, { ...fila, id: 2, score: '5.00', correct_answers: 1, ungraded_answers: 1 }]
    const { attempts } = await (await GET(get(), params('4', 'alumno-1'))).json()
    expect(attempts[0]).toMatchObject({ score: null, sinCalificar: true })
    expect(attempts[1]).toMatchObject({ score: 5 })
    expect(attempts[1].sinCalificar).toBeUndefined()
  })
})

describe('EQB39.2 · un intento corregido a medias en la ficha del grupo', () => {
  it('dice cuántas faltan', async () => {
    const fila = { id: 1, subject: 'M', mode: 'practico', score: '10.00', passed: true, total_questions: 5, correct_answers: 3, ungraded_answers: 2, completed_at: '2026-12-01', assignment_id: 5 }
    base.intentos = [fila, { ...fila, id: 2, ungraded_answers: 0 }]
    const { attempts } = await (await GET(get(), params('4', 'alumno-1'))).json()
    expect(attempts[0]).toMatchObject({ score: 10, porCorregir: 2 })
    expect(attempts[1].porCorregir).toBeUndefined()
  })
})

describe('EQD1.4 · el diagnóstico sin su cuestionario', () => {
  it('llega marcado como diagnóstico, y la práctica no', async () => {
    const fila = { id: 1, subject: 'Matemática', mode: 'practico', score: '6', passed: true, total_questions: 5, correct_answers: 3, ungraded_answers: 0, attempt_number: 1, completed_at: '2026-12-01', assignment_id: null, es_practica_extra: false, assignment_title: null }
    base.intentos = [{ ...fila, es_diagnostico: true }, { ...fila, id: 2, es_diagnostico: false }]
    const cuerpo = await (await GET(get(), params('4', 'alumno-1'))).json()
    expect(cuerpo.attempts.map((a: { diagnostico?: boolean }) => a.diagnostico)).toEqual([true, undefined])
  })
})
