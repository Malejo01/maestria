/** EQC6.2 · Una pestaña vieja no le gasta una práctica del día a quien está ahora. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn(), reservar: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => ({ id: 'beto', isGuest: true }) }))
vi.mock('@/lib/practica-extra-server', () => ({ leerEstadoDePracticaExtra: vi.fn(), reservarPracticaExtra: m.reservar }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { POST } from './route'
import { ERRORES_API } from '@/lib/textos'

const pedir = (duenio?: string) => POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ asignacion: 5, duenio }) }))

beforeEach(() => {
  vi.clearAllMocks()
  m.sql.mockResolvedValue([])
  m.reservar.mockResolvedValue({ ok: true, id: 1, classroomId: 3, config: {}, restantes: 2 })
})

describe('POST /api/student/practica-extra · de quién es la pantalla', () => {
  it('de otra persona: 409 y no se reserva', async () => {
    const res = await pedir('ana')
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: ERRORES_API.entroOtraPersona, codigo: 'resultado_de_otra_cuenta' })
    expect(m.reservar).not.toHaveBeenCalled()
  })
  it.each(['beto', undefined])('la propia, o un cliente viejo (%s): reserva', async (duenio) => {
    expect((await pedir(duenio)).status).toBe(200)
  })
  it('de un invitado que quedó unido a quien pide: reserva', async () => {
    m.sql.mockResolvedValue([{ uno: 1 }])
    expect((await pedir('ana')).status).toBe(200)
  })
})
