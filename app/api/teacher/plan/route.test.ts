import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS302b · el plan del docente: GET y POST piden docente (403); el POST sólo acepta «empezar-prueba» (400); camino feliz de los dos. */
const m = vi.hoisted(() => ({
  docente: { id: 'docente-1', email: 'd@x.invalid' } as { id: string; email: string } | null,
  plan: vi.fn(),
  iniciar: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/plan-del-panel-server', () => ({ planDelPanel: m.plan }))
vi.mock('@/lib/planes-server', () => ({ iniciarPrueba: m.iniciar }))

import { GET, POST } from './route'

const post = (c: unknown) => POST(new Request('http://x.test/api', { method: 'POST', body: typeof c === 'string' ? c : JSON.stringify(c) }))

beforeEach(() => {
  m.docente = { id: 'docente-1', email: 'd@x.invalid' }
  m.plan.mockReset().mockResolvedValue({ estado: 'prueba' })
  m.iniciar.mockReset().mockResolvedValue(true)
})

describe('/api/teacher/plan', () => {
  it('GET sin docente: 403 y no lee el plan', async () => {
    m.docente = null
    expect((await GET()).status).toBe(403)
    expect(m.plan).not.toHaveBeenCalled()
  })

  it('GET: el plan de la docente', async () => {
    expect(await (await GET()).json()).toEqual({ estado: 'prueba' })
    expect(m.plan).toHaveBeenCalledWith('docente-1', 'd@x.invalid')
  })

  it('POST sin docente: 403 y no arranca nada', async () => {
    m.docente = null
    expect((await post({ accion: 'empezar-prueba' })).status).toBe(403)
    expect(m.iniciar).not.toHaveBeenCalled()
  })

  it.each([['cuerpo roto', 'no es json'], ['sin acción', {}], ['otra acción', { accion: 'cancelar' }]])('POST %s: 400', async (_n, c) => {
    expect((await post(c)).status).toBe(400)
    expect(m.iniciar).not.toHaveBeenCalled()
  })

  it('POST camino feliz: arranca la prueba de la docente', async () => {
    const res = await post({ accion: 'empezar-prueba' })
    expect(await res.json()).toEqual({ arranco: true })
    expect(m.iniciar).toHaveBeenCalledWith('docente-1', 'd@x.invalid')
  })
})
