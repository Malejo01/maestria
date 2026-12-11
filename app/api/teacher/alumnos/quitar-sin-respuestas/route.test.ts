import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS302 · quitar en lote a los alumnos sin respuestas: sin docente no hace nada, un cuerpo
 * inválido da 400, y sólo se quita a quienes el servidor vuelve a confirmar (de los suyos).
 */
const m = vi.hoisted(() => ({
  docente: { id: 'docente-1', email: 'd@x.invalid' } as { id: string; email: string } | null,
  filtrar: vi.fn(),
  quitar: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({ filtrarSinRespuestas: m.filtrar, quitarAlumno: m.quitar }))

import { POST } from './route'

const pedir = (cuerpo: unknown) =>
  POST(new Request('http://x.test/api/teacher/alumnos/quitar-sin-respuestas', { method: 'POST', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) }))

beforeEach(() => {
  m.docente = { id: 'docente-1', email: 'd@x.invalid' }
  m.filtrar.mockReset().mockImplementation(async (_d: string, ids: string[]) => ids)
  m.quitar.mockReset().mockResolvedValue(1)
})

describe('POST /api/teacher/alumnos/quitar-sin-respuestas', () => {
  it('sin docente: 403 y no toca nada', async () => {
    m.docente = null
    const res = await pedir({ userIds: ['a'] })
    expect(res.status).toBe(403)
    expect(m.filtrar).not.toHaveBeenCalled()
    expect(m.quitar).not.toHaveBeenCalled()
  })

  it.each([
    ['cuerpo roto', 'no es json'],
    ['sin lista', {}],
    ['lista vacía', { userIds: [] }],
    ['ids vacíos', { userIds: [''] }],
    ['ids que no son texto', { userIds: [1] }],
    ['más de 500', { userIds: Array.from({ length: 501 }, (_, i) => `u${i}`) }],
  ])('%s: 400 y no toca nada', async (_n, cuerpo) => {
    const res = await pedir(cuerpo)
    expect(res.status).toBe(400)
    expect(m.filtrar).not.toHaveBeenCalled()
    expect(m.quitar).not.toHaveBeenCalled()
  })

  it('camino feliz: filtra con el id del docente (sin repetidos) y cuenta los quitados', async () => {
    const res = await pedir({ userIds: ['a', 'b', 'a'] })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ quitados: 2 })
    expect(m.filtrar).toHaveBeenCalledWith('docente-1', ['a', 'b'])
    expect(m.quitar).toHaveBeenCalledTimes(2)
    expect(m.quitar).toHaveBeenCalledWith('docente-1', 'a')
  })

  it('quita sólo a los que el servidor confirma (uno ya respondió o no es suyo)', async () => {
    m.filtrar.mockResolvedValue(['b'])
    const res = await pedir({ userIds: ['a', 'b'] })
    expect(await res.json()).toEqual({ quitados: 1 })
    expect(m.quitar).toHaveBeenCalledTimes(1)
    expect(m.quitar).toHaveBeenCalledWith('docente-1', 'b')
  })

  it('no cuenta al que ya no estaba (quitarAlumno devuelve 0)', async () => {
    m.quitar.mockResolvedValueOnce(0).mockResolvedValueOnce(1)
    expect(await (await pedir({ userIds: ['a', 'b'] })).json()).toEqual({ quitados: 1 })
  })

  it('si falla la base: 500 sin dato de más', async () => {
    m.filtrar.mockRejectedValue(new Error('boom'))
    const res = await pedir({ userIds: ['a'] })
    expect(res.status).toBe(500)
    expect((await res.json()).error).toBeTruthy()
  })
})
