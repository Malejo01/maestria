import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQC6.5 · Solo entran a la cuenta los temas que son de quien pide. */
const m = vi.hoisted(() => ({ migrar: vi.fn(), de: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => ({ id: 'beto', isGuest: false }) }))
vi.mock('@/lib/a-reforzar-alumno-server', () => ({ migrarDebilesDelNavegador: m.migrar }))
vi.mock('@/lib/duenio-del-pedido-server', () => ({ saberSiEsDeQuienPide: m.de }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { POST } from './route'

const tema = (topic: string, duenio?: string) => ({ subject: 'Matemática', topic, topicName: topic, ...(duenio ? { duenio } : {}) })
const pedir = async (debiles: unknown) => (await POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ debiles }) }))).json()

beforeEach(() => {
  vi.clearAllMocks()
  m.migrar.mockImplementation(async (_id: string, temas: unknown[]) => temas.length)
  m.de.mockImplementation(async (duenio: string) => (duenio === 'ana' ? false : duenio === 'dudoso' ? null : true))
})

describe('POST /api/student/a-reforzar (EQC6.5)', () => {
  it('descarta lo ajeno y lo sin dueño, preguntando una vez por dueño', async () => {
    const res = await pedir([tema('t1', 'ana'), tema('t2', 'ana'), tema('t3', 'beto'), tema('t4', 'guest_beto'), tema('t5'), null])
    expect(m.migrar).toHaveBeenCalledWith('beto', [tema('t3', 'beto'), tema('t4', 'guest_beto')])
    expect(res).toEqual({ migrados: 2, aceptados: ['beto', 'guest_beto'], ajenos: ['ana'] })
    expect(m.de.mock.calls.map((c) => c[0])).toEqual(['ana', 'beto', 'guest_beto'])
  })

  it('si no se puede saber, no entra y tampoco se da por ajeno', async () => {
    expect(await pedir([tema('t1', 'dudoso')])).toEqual({ migrados: 0, aceptados: [], ajenos: [] })
  })
})
