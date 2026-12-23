import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS379 · GET /api/teacher/quizzes: el modo y la fecha viajan al WHERE (antes se traía todo y se filtraba en
 * JavaScript); la materia sigue filtrándose en JavaScript (el lower() de la base y el toLowerCase() no coinciden con
 * todas las letras). Para los mismos filtros la respuesta es la misma que antes.
 */
const { sqlMock, getViewer, getTeacherViewer } = vi.hoisted(() => ({ sqlMock: vi.fn(), getViewer: vi.fn(), getTeacherViewer: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer, getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { GET } from './route'

const fila = (id: number, mode: string, subject: string, created: string | null) => ({
  id, user_id: 'doc', teacher_program_id: 3, title: `T${id}`, subject_name: subject, mode, status: 'saved',
  selected_topics: [], question_count: 1, questions: [{ id: 'q' }], pedagogy_context: null, created_at: created ? new Date(created) : null, updated_at: null, tipo: null, borrador: null,
})
const BASE = [
  fila(1, 'teorico', 'Física', '2026-12-01T10:00:00Z'),
  fila(2, 'practico', 'Matemática', '2026-12-05T10:00:00Z'),
  fila(3, 'teorico', 'Matemática II', '2026-12-09T10:00:00Z'),
  fila(4, 'mixto', 'Química', null),
]
// CG6: después de la lista hay una consulta más (el resumen «Mandada a…»): acá se mira la de la lista, la de `teacher_quizzes q`.
const ultimaConsulta = () => {
  const [partes, ...params] = sqlMock.mock.calls.filter(([p]) => (p as TemplateStringsArray).join('?').includes('FROM teacher_quizzes q')).at(-1)!
  return { texto: (partes as TemplateStringsArray).join('?'), params }
}
const pedir = (query = '') => GET(new Request(`http://x/api/teacher/quizzes${query}`))

beforeEach(() => {
  vi.clearAllMocks()
  getViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com', isGuest: false })
  getTeacherViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com' })
  sqlMock.mockResolvedValue(BASE)
})

const ids = async (res: Response) => ((await res.json()).quizzes as { id: number }[]).map((q) => q.id)

describe('GET /api/teacher/quizzes · LS379 filtros', () => {
  it('sin filtros: todas, con sus preguntas y en el orden de la base', async () => {
    const res = await pedir()
    const cuerpo = await res.json()
    expect(cuerpo.quizzes).toHaveLength(4)
    expect(cuerpo.quizzes[0]).toMatchObject({ id: 1, questions: [{ id: 'q' }], mode: 'teorico' })
    expect(await ids(await pedir())).toEqual([1, 2, 3, 4])
  })

  it('el modo llega al WHERE como parámetro (null si no hay)', async () => {
    await pedir('?mode=teorico')
    expect(ultimaConsulta().texto).toMatch(/mode = /)
    expect(ultimaConsulta().params).toContain('teorico')
    await pedir()
    expect(ultimaConsulta().params).not.toContain('teorico')
  })

  it('la fecha llega al WHERE como instante ISO; una fecha inválida no filtra', async () => {
    await pedir('?createdAfter=2026-12-05')
    expect(ultimaConsulta().texto).toMatch(/created_at/)
    expect(ultimaConsulta().params).toContain('2026-12-05T00:00:00.000Z')
    await pedir('?createdAfter=no-es-fecha')
    expect(ultimaConsulta().params.some((p) => typeof p === 'string' && p.startsWith('20'))).toBe(false)
  })

  it('LS379b: una fecha que JavaScript acepta pero Postgres no (año de 5 cifras o negativo) se acota y sigue siendo ISO de 4 cifras', async () => {
    await pedir('?createdAfter=' + encodeURIComponent('+275760-09-13T00:00:00Z'))
    expect(ultimaConsulta().params).toContain('9999-12-31T23:59:59.000Z')
    await pedir('?createdAfter=' + encodeURIComponent('-000100-01-01T00:00:00Z'))
    expect(ultimaConsulta().params).toContain('1970-01-01T00:00:00.000Z')
  })

  it('la materia del programa llega al WHERE; sin programId trae todas', async () => {
    await pedir('?programId=3')
    expect(ultimaConsulta().params).toContain(3)
    await pedir()
    expect(ultimaConsulta().params).not.toContain(3)
  })

  it('programId inválido: 400, sin consultar', async () => {
    expect((await pedir('?programId=abc')).status).toBe(400)
    expect((await pedir('?programId=0')).status).toBe(400)
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('la materia se filtra en JavaScript, sin tildes ni mayúsculas distintas del texto pedido', async () => {
    expect(await ids(await pedir('?subject=matem'))).toEqual([2, 3])
    expect(await ids(await pedir('?subject=%20FÍSICA%20'))).toEqual([1])
    expect(await ids(await pedir('?subject=zzz'))).toEqual([])
  })

  it('se quedan todas las filas que devuelve la base: no vuelve a filtrar modo ni fecha en JavaScript', async () => {
    sqlMock.mockResolvedValue([BASE[0], BASE[2]])
    expect(await ids(await pedir('?mode=teorico&createdAfter=2026-12-01'))).toEqual([1, 3])
  })

  it('sin sesión 401; sin ser docente, lista vacía y sin consultar', async () => {
    getViewer.mockResolvedValue(null)
    expect((await pedir()).status).toBe(401)
    getViewer.mockResolvedValue({ id: 'a', isGuest: false })
    getTeacherViewer.mockResolvedValue(null)
    expect(await (await pedir()).json()).toEqual({ quizzes: [] })
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('LS383 · resumen=1: la misma lista sin las preguntas (y sin pedirlas a la base)', async () => {
    sqlMock.mockResolvedValue(BASE.map((f) => ({ ...f, questions: null })))
    const res = await pedir('?resumen=1')
    const cuerpo = await res.json()
    expect(cuerpo.quizzes.map((q: { id: number }) => q.id)).toEqual([1, 2, 3, 4])
    for (const q of cuerpo.quizzes) expect(q).not.toHaveProperty('questions')
    expect(cuerpo.quizzes[0]).toMatchObject({ id: 1, title: 'T1', question_count: 1, mode: 'teorico' })
    expect(ultimaConsulta().params).toContain(true)
    expect(ultimaConsulta().texto).toMatch(/CASE WHEN/)
  })

  it('LS383 · sin resumen (o con resumen=0) trae las preguntas como siempre', async () => {
    for (const q of ['', '?resumen=0', '?resumen=si']) {
      const cuerpo = await (await pedir(q)).json()
      expect(cuerpo.quizzes[0].questions).toEqual([{ id: 'q' }])
      expect(ultimaConsulta().params).toContain(false)
    }
  })

  it('LS383 · resumen se combina con los filtros', async () => {
    sqlMock.mockResolvedValue([BASE[0], BASE[2]].map((f) => ({ ...f, questions: null })))
    expect(await ids(await pedir('?resumen=1&mode=teorico&subject=f%C3%ADs'))).toEqual([1])
    expect(ultimaConsulta().params).toContain('teorico')
  })
})
