import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * CG6 · Permisos: el resumen «Mandada a…» de GET /api/teacher/quizzes.
 *
 * La base simulada SABE de quién es cada grupo y cada tarea: devuelve las asignaciones solo si la consulta trae el id
 * de la docente dueña (en `c.teacher_id` y en el filtro de tareas). Se exige:
 *   1. otra docente, con los mismos ids de tarea de la dueña, no ve ni el nombre de sus grupos ni sus fechas;
 *   2. la consulta del resumen lleva SIEMPRE el id de la sesión, nunca uno que venga del pedido (`?programId=`, `?tarea=`…);
 *   3. un alumno no recibe nada (403) y sin sesión es 401;
 *   4. control positivo: la dueña sí ve su grupo (si alguien saca el filtro, la simulada deja de acertar).
 */
vi.setConfig({ testTimeout: 60_000 })

const { sesion, consultas } = vi.hoisted(() => ({
  sesion: { actual: null as null | { id: string; email: string; isGuest: boolean; role: string } },
  consultas: [] as { texto: string; valores: unknown[] }[],
}))

vi.mock('@/lib/db', () => {
  const sql = async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?').replace(/\s+/g, ' ').trim()
    consultas.push({ texto, valores })
    if (texto.includes('information_schema') || texto.includes('to_regclass')) return [{ tabla: 'existe', marca: true }]
    if (texto.includes('FROM classroom_assignments')) {
      // Solo la dueña (id en los dos filtros) ve sus asignaciones.
      return valores.filter((v) => v === 'docente-dueña').length >= 2
        ? [{ teacher_quiz_id: 11, classroom_id: 7, name: 'Grupo secreto de la dueña', due_at: new Date('2026-12-26T02:59:00Z'), individual: false, para_varios: false, destinatarios: 0 }]
        : []
    }
    if (texto.includes('FROM teacher_quizzes')) {
      const dueña = valores.includes('docente-dueña')
      return dueña
        ? [{ id: 11, user_id: 'docente-dueña', teacher_program_id: 3, title: 'T', subject_name: 'M', mode: 'teorico', status: 'saved', selected_topics: [], question_count: 1, questions: [], pedagogy_context: null, created_at: new Date(), updated_at: null, tipo: null, borrador: null }]
        : []
    }
    return []
  }
  return { sql: Object.assign(sql, { query: async () => [], transaction: async () => [] }) }
})
vi.mock('@/lib/auth-session', () => {
  const docente = async () => (sesion.actual && !sesion.actual.isGuest && sesion.actual.role === 'DOCENTE' ? sesion.actual : null)
  return { getViewer: async () => sesion.actual, getTeacherViewer: docente, getAdminViewer: async () => null, getSession: async () => null, requireTeacher: docente }
})
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

const DUEÑA = { id: 'docente-dueña', email: 'd@ejemplo.test', isGuest: false, role: 'DOCENTE' }
const OTRA = { id: 'docente-otra', email: 'o@ejemplo.test', isGuest: false, role: 'DOCENTE' }
const ALUMNO = { id: 'alumno-A', email: 'a@ejemplo.test', isGuest: false, role: 'ALUMNO' }

async function pedir(query = '') {
  const { GET } = await import('@/app/api/teacher/quizzes/route')
  return GET(new Request(`http://x/api/teacher/quizzes${query}`))
}
const delResumen = () => consultas.filter((c) => c.texto.includes('FROM classroom_assignments'))

beforeEach(() => {
  consultas.length = 0
  sesion.actual = null
})

describe('GET /api/teacher/quizzes · CG6 resumen «Mandada a…» ajeno', () => {
  it('control positivo: la dueña ve su grupo', async () => {
    sesion.actual = DUEÑA
    const { quizzes } = await (await pedir()).json()
    expect(quizzes[0].mandadas).toEqual([expect.objectContaining({ classroomId: 7, grupo: 'Grupo secreto de la dueña' })])
  })

  it('otra docente no ve nada de la dueña, ni con los parámetros de la dueña', async () => {
    sesion.actual = OTRA
    for (const q of ['', '?programId=3', '?tarea=11&classroomId=7']) {
      const res = await pedir(q)
      const texto = await res.text()
      expect(texto).not.toContain('Grupo secreto')
      expect(texto).not.toContain('docente-dueña')
    }
  })

  it('la consulta del resumen lleva el id de la sesión en los dos filtros y ningún id del pedido', async () => {
    sesion.actual = OTRA
    await pedir('?programId=3&teacherId=docente-dueña')
    for (const c of delResumen()) {
      expect(c.valores.filter((v) => v === 'docente-otra').length).toBeGreaterThanOrEqual(2)
      expect(c.valores).not.toContain('docente-dueña')
    }
  })

  it('un alumno no recibe tareas ni resumen, y sin sesión es 401', async () => {
    sesion.actual = ALUMNO
    const res = await pedir()
    expect(JSON.stringify(await res.json())).not.toContain('Grupo secreto')
    expect(delResumen()).toHaveLength(0)
    sesion.actual = null
    expect((await pedir()).status).toBe(401)
    expect(delResumen()).toHaveLength(0)
  })
})
