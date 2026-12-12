import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS404 · Lo que se escribe en la ficha de un alumno (qué prepara, «otro») no admite caracteres de control. */
const m = vi.hoisted(() => ({ guardarContexto: vi.fn(), guardarPreparacion: vi.fn() }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'docente', email: 'd@example.com' }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({
  LARGO_MAXIMO_CONTEXTO: 120,
  guardarContexto: m.guardarContexto,
  leerFichaAlumno: vi.fn(),
  quitarAlumno: vi.fn(),
}))
vi.mock('@/lib/fichas-server', async (importar) => ({ ...(await importar<typeof import('@/lib/fichas-server')>()), leerPreparacionDe: vi.fn() }))
vi.mock('@/lib/preparacion-server', () => ({ guardarPreparacion: m.guardarPreparacion, tieneLa051: async () => true }))

import { PATCH } from './route'

const ctx = { params: Promise.resolve({ userId: 'beto' }) }
const patch = (cuerpo: unknown) => PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(cuerpo) }), ctx)

beforeEach(() => {
  vi.clearAllMocks()
  m.guardarContexto.mockResolvedValue(true)
  m.guardarPreparacion.mockResolvedValue(true)
})

describe('PATCH /api/teacher/alumnos/[userId] · LS404', () => {
  it('{ contexto } con un carácter de control: 400 y no guarda', async () => {
    for (const c of ['\u0000', '\n', '\t', '\u007F', '\u2028']) {
      expect((await patch({ contexto: `Análisis${c}I` })).status, JSON.stringify(c)).toBe(400)
    }
    expect(m.guardarContexto).not.toHaveBeenCalled()
  })
  it('{ contexto } que no es texto: 400', async () => {
    expect((await patch({ contexto: 5 })).status).toBe(400)
    expect((await patch({ contexto: { a: 1 } })).status).toBe(400)
    expect(m.guardarContexto).not.toHaveBeenCalled()
  })
  it('{ contexto } normal, con tildes: 200', async () => {
    expect((await patch({ contexto: 'Análisis I — mesa de diciembre' })).status).toBe(200)
  })
  it('{ preparacion } con «otro» con un control: 400 y no guarda', async () => {
    const res = await patch({ classroomId: 9, preparacion: { tipo: 'otro', otro: 'Olim\u0000píada', fecha: null } })
    expect(res.status).toBe(400)
    expect(m.guardarPreparacion).not.toHaveBeenCalled()
  })
  it('{ preparacion } con «otro» normal: 200', async () => {
    expect((await patch({ classroomId: 9, preparacion: { tipo: 'otro', otro: 'Olimpíada', fecha: null } })).status).toBe(200)
  })
})
