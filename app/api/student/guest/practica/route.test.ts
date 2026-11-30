import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getViewer, practicasQueQuedanAlInvitado, gruposConPracticaApagada, captureRouteFailure } = vi.hoisted(() => ({
  getViewer: vi.fn(),
  practicasQueQuedanAlInvitado: vi.fn(),
  gruposConPracticaApagada: vi.fn(),
  captureRouteFailure: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))
vi.mock('@/lib/practica-invitado-server', () => ({ practicasQueQuedanAlInvitado, gruposConPracticaApagada }))

import { GET } from './route'

beforeEach(() => {
  vi.clearAllMocks()
  getViewer.mockResolvedValue({ id: 'guest:1', isGuest: true })
  practicasQueQuedanAlInvitado.mockResolvedValue(2)
  gruposConPracticaApagada.mockResolvedValue([])
})

describe('AG8 · GET /api/student/guest/practica', () => {
  it('invitado: devuelve lo que le queda, el tope de 3 y los grupos con la práctica apagada', async () => {
    gruposConPracticaApagada.mockResolvedValue([7])
    const cuerpo = await (await GET()).json()
    expect(cuerpo).toEqual({ invitado: true, quedan: 2, limite: 3, gruposApagados: [7] })
    expect(practicasQueQuedanAlInvitado).toHaveBeenCalledWith('guest:1')
  })

  it('invitado sin usar nada: quedan 3', async () => {
    practicasQueQuedanAlInvitado.mockResolvedValue(3)
    expect((await (await GET()).json()).quedan).toBe(3)
  })

  it('invitado que ya usó las 3: quedan 0 (no negativo)', async () => {
    practicasQueQuedanAlInvitado.mockResolvedValue(0)
    expect((await (await GET()).json()).quedan).toBe(0)
  })

  it('con cuenta o sin sesión: no es invitado y no se consulta nada', async () => {
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    expect(await (await GET()).json()).toEqual({ invitado: false })
    getViewer.mockResolvedValue(null)
    expect(await (await GET()).json()).toEqual({ invitado: false })
    expect(practicasQueQuedanAlInvitado).not.toHaveBeenCalled()
  })

  it('si falla la lectura: responde 200 con el tope completo (la puerta real es la del servidor), sin grupos apagados, y lo reporta', async () => {
    practicasQueQuedanAlInvitado.mockRejectedValue(new Error('db caída'))
    const res = await GET()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ invitado: true, quedan: 3, limite: 3, gruposApagados: [] })
    expect(captureRouteFailure).toHaveBeenCalledTimes(1)
  })
})
