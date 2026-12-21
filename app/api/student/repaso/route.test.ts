import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getViewer, paraRepasarHoy } = vi.hoisted(() => ({ getViewer: vi.fn(), paraRepasarHoy: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/repaso-server', () => ({ paraRepasarHoy }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { GET } from './route'

const pedir = (query = '') => GET(new Request(`http://x/api/student/repaso${query}`))

beforeEach(() => {
  vi.clearAllMocks()
  paraRepasarHoy.mockResolvedValue([{ id: 'q1' }])
})

describe('CW3 · GET /api/student/repaso', () => {
  it('invitado con materia: lo que devuelve paraRepasarHoy con SU id', async () => {
    getViewer.mockResolvedValue({ id: 'g1', isGuest: true })
    expect(await (await pedir('?materia=Historia')).json()).toEqual({ preguntas: [{ id: 'q1' }] })
    expect(paraRepasarHoy).toHaveBeenCalledWith('g1', 'Historia')
  })

  it('invitado sin materia: [] y no se lee nada (/aula no cambia)', async () => {
    getViewer.mockResolvedValue({ id: 'g1', isGuest: true })
    expect(await (await pedir()).json()).toEqual({ preguntas: [] })
    expect(await (await pedir('?materia=')).json()).toEqual({ preguntas: [] })
    expect(paraRepasarHoy).not.toHaveBeenCalled()
  })

  it('sin sesión: []', async () => {
    getViewer.mockResolvedValue(null)
    expect(await (await pedir('?materia=Historia')).json()).toEqual({ preguntas: [] })
    expect(paraRepasarHoy).not.toHaveBeenCalled()
  })

  it('cuenta: con y sin materia, como siempre', async () => {
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    await pedir('?materia=Historia')
    await pedir()
    expect(paraRepasarHoy).toHaveBeenNthCalledWith(1, 'u1', 'Historia')
    expect(paraRepasarHoy).toHaveBeenNthCalledWith(2, 'u1', undefined)
  })

  it('si la lectura falla: 500', async () => {
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    paraRepasarHoy.mockRejectedValue(new Error('x'))
    expect((await pedir()).status).toBe(500)
  })
})
