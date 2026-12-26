import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  borrarInvitacion: vi.fn(),
  leerPreparacionDe: vi.fn(),
  guardarPreparacionDeInvitacion: vi.fn(),
  tieneLa051: vi.fn(),
  borrarFechaDeLaFicha: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({ borrarInvitacion: m.borrarInvitacion }))
vi.mock('@/lib/fichas-server', async (importar) => ({
  ...(await importar<typeof import('@/lib/fichas-server')>()),
  leerPreparacionDe: m.leerPreparacionDe,
  borrarFechaDeLaFicha: m.borrarFechaDeLaFicha,
}))
vi.mock('@/lib/preparacion-server', () => ({
  guardarPreparacionDeInvitacion: m.guardarPreparacionDeInvitacion,
  tieneLa051: m.tieneLa051,
}))

import { FICHA_PREPARACION } from '@/lib/textos'
import { DELETE, GET, PATCH } from './route'

const ctx = (id = '7') => ({ params: Promise.resolve({ id }) })
const patch = (cuerpo: unknown, id = '7') =>
  PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(cuerpo) }), ctx(id))
const PREP = { tipo: 'ingreso', otro: '', fecha: '2027-02-01' }
const GRUPO = { classroomId: 9, materia: 'Física', preparacion: PREP }

beforeEach(() => {
  vi.clearAllMocks()
  m.getTeacherViewer.mockResolvedValue({ id: 'docente', email: 'd@example.com' })
  m.tieneLa051.mockResolvedValue(true)
  m.guardarPreparacionDeInvitacion.mockResolvedValue(true)
  m.borrarInvitacion.mockResolvedValue(true)
  m.leerPreparacionDe.mockResolvedValue({ hayLa051: true, grupos: [GRUPO] })
})

describe('GET /api/teacher/alumnos/invitaciones/[id] (AE4)', () => {
  it('devuelve hayLa051 y el grupo (uno solo) de esa invitación', async () => {
    const res = await GET(new Request('http://x'), ctx())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ hayLa051: true, grupos: [GRUPO] })
    expect(m.leerPreparacionDe).toHaveBeenCalledWith('docente', { invitacionId: 7 })
  })

  it('sin la 051: hayLa051 false', async () => {
    m.leerPreparacionDe.mockResolvedValue({ hayLa051: false, grupos: [] })
    expect(await (await GET(new Request('http://x'), ctx())).json()).toEqual({ hayLa051: false, grupos: [] })
  })

  it('no existe o no es suya: 404; id inválido: 400; falla: 500; no docente: 403', async () => {
    m.leerPreparacionDe.mockResolvedValue(null)
    expect((await GET(new Request('http://x'), ctx())).status).toBe(404)
    expect((await GET(new Request('http://x'), ctx('abc'))).status).toBe(400)
    expect((await GET(new Request('http://x'), ctx('0'))).status).toBe(400)
    m.leerPreparacionDe.mockRejectedValue(new Error('conexión caída'))
    expect((await GET(new Request('http://x'), ctx())).status).toBe(500)
    m.getTeacherViewer.mockResolvedValue(null)
    expect((await GET(new Request('http://x'), ctx())).status).toBe(403)
  })
})

describe('PATCH /api/teacher/alumnos/invitaciones/[id] (AE4)', () => {
  it('200 y la guarda', async () => {
    const res = await patch({ preparacion: PREP })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ preparacion: PREP })
    expect(m.guardarPreparacionDeInvitacion).toHaveBeenCalledWith('docente', 7, PREP)
  })

  it('400 con { error, errores } por campo', async () => {
    const res = await patch({ preparacion: { tipo: 'nada' } })
    expect(res.status).toBe(400)
    const cuerpo = await res.json()
    expect(cuerpo.errores).toHaveProperty('tipo')
    expect(typeof cuerpo.error).toBe('string')
    expect(m.guardarPreparacionDeInvitacion).not.toHaveBeenCalled()
  })

  it('sin la 051: 409 con FICHA_PREPARACION.sinActualizar', async () => {
    m.tieneLa051.mockResolvedValue(false)
    const res = await patch({ preparacion: PREP })
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe(FICHA_PREPARACION.sinActualizar)
  })

  it('invitación que no es suya: 404; id inválido: 400; falla la 051: 500; no docente: 403', async () => {
    m.guardarPreparacionDeInvitacion.mockResolvedValue(false)
    expect((await patch({ preparacion: PREP })).status).toBe(404)
    expect((await patch({ preparacion: PREP }, 'x')).status).toBe(400)
    m.tieneLa051.mockRejectedValue(new Error('conexión caída'))
    expect((await patch({ preparacion: PREP })).status).toBe(500)
    m.getTeacherViewer.mockResolvedValue(null)
    expect((await patch({ preparacion: PREP })).status).toBe(403)
  })

  it('sin la clave preparacion: se toma como «sin dato» (no rompe)', async () => {
    const res = await patch({})
    expect(res.status).toBe(200)
    expect(m.guardarPreparacionDeInvitacion).toHaveBeenCalledWith('docente', 7, { tipo: null, otro: '', fecha: null })
  })
})

describe('DELETE /api/teacher/alumnos/invitaciones/[id] (sin cambios)', () => {
  it('la borra; si no existe, 404', async () => {
    expect((await DELETE(new Request('http://x'), ctx())).status).toBe(200)
    m.borrarInvitacion.mockResolvedValue(false)
    expect((await DELETE(new Request('http://x'), ctx())).status).toBe(404)
  })
})

describe('EQC8.1 · la fecha de examen borrada', () => {
  const sinFecha = { tipo: 'mesa', otro: '', fecha: null }

  it('con borrarFecha y sin fecha, limpia también la ficha de esta docente y este alumno', async () => {
    expect((await patch({ preparacion: sinFecha, borrarFecha: true })).status).toBe(200)
    expect(m.borrarFechaDeLaFicha).toHaveBeenCalledWith('docente', { invitacionId: 7 })
  })

  it('un pedido sin fecha que no dice que la borró no toca la ficha', async () => {
    await patch({ preparacion: { tipo: 'mesa', otro: '' } })
    await patch({ preparacion: sinFecha })
    expect(m.borrarFechaDeLaFicha).not.toHaveBeenCalled()
  })

  it('con una fecha puesta, borrarFecha no vale', async () => {
    await patch({ preparacion: { ...sinFecha, fecha: '2027-02-01' }, borrarFecha: true })
    expect(m.borrarFechaDeLaFicha).not.toHaveBeenCalled()
  })
})
