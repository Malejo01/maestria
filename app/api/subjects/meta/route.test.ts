import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS499 · GET /api/subjects/meta: solo cuentas (no invitados), con tope de 20 nombres. */
const { getViewer, resolveSubjectMetaBatch, captureRouteFailure } = vi.hoisted(() => ({
  getViewer: vi.fn(),
  resolveSubjectMetaBatch: vi.fn(),
  captureRouteFailure: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/subjects', () => ({ resolveSubjectMetaBatch }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))

import { GET } from './route'

const pedir = (query: string) => GET(new Request(`http://x/api/subjects/meta${query}`))

beforeEach(() => {
  vi.clearAllMocks()
  getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
  resolveSubjectMetaBatch.mockResolvedValue({ Matemática: { emoji: 'x' } })
})

describe('LS499 · GET /api/subjects/meta', () => {
  it('sin sesión y como invitado: 401 y no se resuelve nada', async () => {
    getViewer.mockResolvedValue(null)
    expect((await pedir('?names=Matematica')).status).toBe(401)
    getViewer.mockResolvedValue({ id: 'g', isGuest: true })
    expect((await pedir('?names=Matematica')).status).toBe(401)
    expect(resolveSubjectMetaBatch).not.toHaveBeenCalled()
  })

  it('sin nombres: devuelve vacío sin consultar', async () => {
    for (const q of ['', '?names=', '?names=%20,%20,']) {
      expect(await (await pedir(q)).json()).toEqual({ subjects: {} })
    }
    expect(resolveSubjectMetaBatch).not.toHaveBeenCalled()
  })

  it('camino feliz: recorta espacios y descarta vacíos', async () => {
    const res = await pedir('?names=%20Matem%C3%A1tica%20,,Historia')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ subjects: { Matemática: { emoji: 'x' } } })
    expect(resolveSubjectMetaBatch).toHaveBeenCalledWith(['Matemática', 'Historia'])
  })

  it('más de 20 nombres: solo se resuelven los primeros 20', async () => {
    const nombres = Array.from({ length: 35 }, (_, i) => `m${i}`).join(',')
    await pedir(`?names=${nombres}`)
    expect(resolveSubjectMetaBatch.mock.calls[0][0]).toHaveLength(20)
  })

  it('la lectura falla: 500 y se informa', async () => {
    resolveSubjectMetaBatch.mockRejectedValue(new Error('x'))
    expect((await pedir('?names=a')).status).toBe(500)
    expect(captureRouteFailure).toHaveBeenCalledOnce()
  })
})
