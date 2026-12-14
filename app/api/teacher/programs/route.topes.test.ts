import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, getViewer } = vi.hoisted(() => ({ sqlMock: vi.fn(), getViewer: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/subjects', () => ({ upsertTeacherSubject: vi.fn() }))
vi.mock('@/lib/grado-server', () => ({ resolveGradoForNivel: async (_n: unknown, g: unknown) => g }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar: async () => null }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues: vi.fn() }))

import { POST } from './route'

const unidad = { id: 'u1', name: 'Unidad', topics: [{ id: 't1', name: 'Tema' }] }
const perfil = { level: 'Secundario', degree: '5to', academicYear: '2026', complexity: 'media', assessmentStyle: 'mixto' }
const cuerpo = { subjectName: 'Física', units: [unidad], pedagogyProfile: perfil, nivel: 'Secundario', grado: '5to Año' }
const crear = (extra: Record<string, unknown> = {}) => POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ ...cuerpo, ...extra }) }))
const inserciones = () => sqlMock.mock.calls.filter(([p]) => (p as TemplateStringsArray).join('?').includes('INSERT INTO teacher_programs'))

beforeEach(() => {
  vi.clearAllMocks()
  getViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com', isGuest: false })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('FROM users')) return [{ role: 'DOCENTE' }]
    if (q.includes('INSERT INTO teacher_programs')) return [{ id: 9 }]
    return []
  })
})

describe('POST /api/teacher/programs · LS273 topes', () => {
  it('nombre de materia de más de 120 caracteres: 400 y no inserta', async () => {
    const res = await crear({ subjectName: 'a'.repeat(121) })
    expect(res.status).toBe(400)
    expect(inserciones()).toHaveLength(0)
  })
  it('más unidades que el tope: 400 y no inserta', async () => {
    const res = await crear({ units: Array.from({ length: 101 }, (_, i) => ({ ...unidad, id: `u${i}` })) })
    expect(res.status).toBe(400)
    expect(inserciones()).toHaveLength(0)
  })
  it('un peso de archivo que no es número se guarda como nulo, no como NaN', async () => {
    const res = await crear({ sourceFileName: 'p.pdf', sourceFileSizeBytes: 'abc' })
    expect(res.status).toBe(200)
    expect(inserciones()[0].slice(1).some((v) => typeof v === 'number' && Number.isNaN(v))).toBe(false)
  })
})
