import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS404 · Editar una materia: el nombre y la jurisdicción no admiten caracteres de control; un nombre viejo con ellos puede reenviarse igual. */
const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))

vi.mock('@/auth', () => ({ auth: async () => ({ user: { id: 'd1', email: 'd@x.com' } }) }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/subjects', () => ({ upsertTeacherSubject: vi.fn() }))
vi.mock('@/lib/grado-server', () => ({ resolveGradoForNivel: async (_n: unknown, g: unknown) => g }))

import { PATCH } from './route'

const unidades = [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema' }] }]
const perfil = { level: 'Superior', degree: 'Psicología', academicYear: '1º', complexity: 'media', assessmentStyle: 'mixto' }
let nombreGuardado = 'Psicología'
let jurisdiccionGuardada = 'Salta'
const actualizaciones = () => sqlMock.mock.calls.filter(([p]) => (p as TemplateStringsArray).join('?').includes('UPDATE teacher_programs') && (p as TemplateStringsArray).join('?').includes('subject_name ='))
const params = { params: Promise.resolve({ id: '18' }) }
const editar = (cuerpo: Record<string, unknown>) => PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(cuerpo) }), params)

beforeEach(() => {
  vi.clearAllMocks()
  nombreGuardado = 'Psicología'
  jurisdiccionGuardada = 'Salta'
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('FROM users')) return [{ role: 'DOCENTE' }]
    const fila = { id: 18, user_id: 'd1', subject_name: nombreGuardado, icon_name: 'book-open', color_name: 'teal', pedagogy_profile: perfil, units: unidades, nivel: 'Superior', grado: '1º', jurisdiccion: jurisdiccionGuardada, created_from: 'manual' }
    if (q.includes('FROM teacher_programs') || q.includes('UPDATE teacher_programs')) return [fila]
    return []
  })
})

describe('PATCH /api/teacher/programs/[id] · LS404', () => {
  it('un nombre nuevo con un carácter de control: 400 y no escribe', async () => {
    expect((await editar({ subjectName: 'Psico\u0000logía' })).status).toBe(400)
    expect((await editar({ subjectName: 'Psico\nlogía' })).status).toBe(400)
    expect(actualizaciones()).toHaveLength(0)
  })
  it('un nombre que no es texto: 400', async () => {
    expect((await editar({ subjectName: ['Psicología'] })).status).toBe(400)
    expect(actualizaciones()).toHaveLength(0)
  })
  it('un nombre viejo con controles puede reenviarse igual (no se rompe el autoguardado)', async () => {
    nombreGuardado = 'Psico\u0007logía'
    expect((await editar({ subjectName: 'Psico\u0007logía' })).status).toBe(200)
  })
  it('un nombre normal pasa; una jurisdicción con controles o enorme, no', async () => {
    expect((await editar({ subjectName: 'Psicología II' })).status).toBe(200)
    expect((await editar({ jurisdiccion: 'Sal\u0000ta' })).status).toBe(400)
    expect((await editar({ jurisdiccion: 'a'.repeat(200) })).status).toBe(400)
  })
  it('LS404b · una jurisdicción vieja con controles o larga puede reenviarse igual (el asistente la manda siempre)', async () => {
    jurisdiccionGuardada = 'Sal\u0007ta'
    expect((await editar({ subjectName: 'Psicología II', jurisdiccion: 'Sal\u0007ta' })).status).toBe(200)
    jurisdiccionGuardada = 'a'.repeat(200)
    expect((await editar({ jurisdiccion: 'a'.repeat(200) })).status).toBe(200)
  })
})
