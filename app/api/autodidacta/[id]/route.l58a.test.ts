/** L58 · C687 (revisión) — Al archivar y al desarchivar se reescribe la cookie de la barra. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ archivar: vi.fn(), contexto: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => ({ id: 'alu-1', isGuest: false }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/autodidacta-server', async (original) => ({ ...(await original<object>()), archivarMateria: m.archivar }))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: m.contexto }))

import { PATCH } from './route'

const patch = (cuerpo: unknown) => PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(cuerpo) }), { params: Promise.resolve({ id: '7' }) })

beforeEach(() => vi.clearAllMocks())

describe('C687 · archivar y desarchivar', () => {
  it.each([true, false])('archivar: %s → se reescribe la cookie', async (archivar) => {
    m.archivar.mockResolvedValue({ archivada: archivar })
    expect((await patch({ archivar })).status).toBe(200)
    expect(m.contexto).toHaveBeenCalledWith('alu-1')
  })

  it('materia ajena: 404 y no se toca', async () => {
    m.archivar.mockResolvedValue(null)
    expect((await patch({ archivar: true })).status).toBe(404)
    expect(m.contexto).not.toHaveBeenCalled()
  })
})
