import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS404 · El nombre de una materia y sus datos de texto no admiten caracteres de control, y los metadatos del archivo tienen tope. */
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

describe('POST /api/teacher/programs · LS404', () => {
  it('nombre de materia con un carácter de control: 400 y no inserta', async () => {
    for (const nombre of ['Fí\u0000sica', 'Fí\nsica', 'Fí\u007Fsica']) {
      expect((await crear({ subjectName: nombre })).status).toBe(400)
    }
    expect(inserciones()).toHaveLength(0)
  })
  it('nombre de materia que no es texto: 400 (no se guarda «[object Object]»)', async () => {
    expect((await crear({ subjectName: { a: 1 } })).status).toBe(400)
    expect(inserciones()).toHaveLength(0)
  })
  it('un nombre con tildes y signos sigue pasando', async () => {
    expect((await crear({ subjectName: 'Matemática II (cursada 2026) — «A»' })).status).toBe(200)
  })
  it('el nombre del archivo y su tipo se guardan sin controles y con tope', async () => {
    const res = await crear({ sourceFileName: `programa\u0000${'x'.repeat(400)}.pdf`, sourceMimeType: `application/pdf\n${'y'.repeat(300)}` })
    expect(res.status).toBe(200)
    const valores = inserciones()[0].slice(1) as unknown[]
    const nombre = valores.find((v) => typeof v === 'string' && v.startsWith('programa')) as string
    const tipo = valores.find((v) => typeof v === 'string' && v.startsWith('application/pdf')) as string
    expect(nombre.length).toBeLessThanOrEqual(255)
    expect(nombre).not.toMatch(/\u0000/)
    expect(tipo.length).toBeLessThanOrEqual(100)
    expect(tipo).not.toMatch(/\n/)
  })
  it('un ícono o un color que no son un identificador corto vuelven al valor por defecto', async () => {
    const res = await crear({ iconName: 'x'.repeat(500), colorName: 'rojo\u0000' })
    expect(res.status).toBe(200)
    const valores = inserciones()[0].slice(1) as unknown[]
    expect(valores).toContain('book-open')
    expect(valores).toContain('teal')
    expect(valores).not.toContain('x'.repeat(500))
  })
  it('una jurisdicción con controles o enorme: 400', async () => {
    expect((await crear({ jurisdiccion: 'Buenos\u0000Aires' })).status).toBe(400)
    expect((await crear({ jurisdiccion: 'a'.repeat(200) })).status).toBe(400)
    expect(inserciones()).toHaveLength(0)
  })
})
