import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS302b · la materia de ejemplo: sin docente 401 en los tres verbos y sin escribir; área inválida 400; sin migrar 409; camino feliz con el id de la docente; GET y DELETE. */
const m = vi.hoisted(() => ({
  docente: { id: 'docente-1' } as { id: string } | null,
  disponible: true,
  crear: vi.fn(),
  borrar: vi.fn(),
  lista: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/materia-de-ejemplo-server', () => ({
  ejemploDisponible: vi.fn(async () => m.disponible),
  ejemplosDelDocente: m.lista,
  crearMateriaDeEjemplo: m.crear,
  borrarMateriasDeEjemplo: m.borrar,
}))

import { DELETE, GET, POST } from './route'

const post = (c: unknown) => POST(new Request('http://x.test/api', { method: 'POST', body: typeof c === 'string' ? c : JSON.stringify(c) }))

beforeEach(() => {
  m.docente = { id: 'docente-1' }
  m.disponible = true
  m.crear.mockReset().mockResolvedValue({ programaId: 8 })
  m.borrar.mockReset().mockResolvedValue(1)
  m.lista.mockReset().mockResolvedValue([{ area: 'matematica' }])
})

describe('/api/teacher/ejemplo', () => {
  it('sin docente: 401 en GET, POST y DELETE, y no toca nada', async () => {
    m.docente = null
    expect((await GET()).status).toBe(401)
    expect((await post({ area: 'matematica' })).status).toBe(401)
    expect((await DELETE()).status).toBe(401)
    expect(m.lista).not.toHaveBeenCalled()
    expect(m.crear).not.toHaveBeenCalled()
    expect(m.borrar).not.toHaveBeenCalled()
  })

  it('GET: los ejemplos de la docente, o lista vacía si no está disponible', async () => {
    expect(await (await GET()).json()).toEqual({ disponible: true, ejemplos: [{ area: 'matematica' }] })
    expect(m.lista).toHaveBeenCalledWith('docente-1')
    m.disponible = false
    expect(await (await GET()).json()).toEqual({ disponible: false, ejemplos: [] })
  })

  it.each([['cuerpo roto', 'no es json'], ['sin área', {}], ['área inventada', { area: 'astrologia' }], ['área que no es texto', { area: 3 }]])(
    'POST %s: 400 y no crea',
    async (_n, c) => {
      expect((await post(c)).status).toBe(400)
      expect(m.crear).not.toHaveBeenCalled()
    },
  )

  it('POST sin migrar: 409', async () => {
    m.crear.mockResolvedValue(null)
    expect((await post({ area: 'derecho' })).status).toBe(409)
  })

  it('POST camino feliz: crea el ejemplo de la docente', async () => {
    expect(await (await post({ area: 'derecho' })).json()).toEqual({ programaId: 8 })
    expect(m.crear).toHaveBeenCalledWith('docente-1', 'derecho')
  })

  it('POST y DELETE: si falla la base, 500', async () => {
    m.crear.mockRejectedValue(new Error('boom'))
    m.borrar.mockRejectedValue(new Error('boom'))
    expect((await post({ area: 'derecho' })).status).toBe(500)
    expect((await DELETE()).status).toBe(500)
  })

  it('DELETE camino feliz: borra los ejemplos de la docente', async () => {
    expect(await (await DELETE()).json()).toEqual({ borradas: 1 })
    expect(m.borrar).toHaveBeenCalledWith('docente-1')
  })
})
