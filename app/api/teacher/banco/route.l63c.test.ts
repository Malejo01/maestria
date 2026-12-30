/** L63 · `?solo=conteo`: cuántas preguntas tiene el banco de una materia, sin traerlas. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getTeacherViewer, leerBanco, contarEnElBanco, captureRouteFailure } = vi.hoisted(() => ({ getTeacherViewer: vi.fn(), leerBanco: vi.fn(), contarEnElBanco: vi.fn(), captureRouteFailure: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/banco-server', () => ({ leerBanco, contarEnElBanco }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))

import { GET } from './route'

const pedir = (query: string) => GET(new Request(`http://x/api/teacher/banco?${query}`))

beforeEach(() => {
  vi.clearAllMocks()
  getTeacherViewer.mockResolvedValue({ id: 'docente-1' })
  contarEnElBanco.mockResolvedValue(7)
})

describe('GET /api/teacher/banco?solo=conteo', () => {
  it('devuelve solo el total, del banco de quien pide, sin leer las preguntas', async () => {
    const res = await pedir('materia=11&solo=conteo&userId=otro')
    expect(await res.json()).toEqual({ total: 7 })
    expect(contarEnElBanco).toHaveBeenCalledWith('docente-1', 11)
    expect(leerBanco).not.toHaveBeenCalled()
  })

  it('sin docente, 401 y no cuenta', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await pedir('materia=11&solo=conteo')).status).toBe(401)
    expect(contarEnElBanco).not.toHaveBeenCalled()
  })

  it.each(['solo=conteo', 'materia=abc&solo=conteo', 'materia=99999999999&solo=conteo'])('sin una materia válida (%s), 400', async (q) => {
    expect((await pedir(q)).status).toBe(400)
    expect(contarEnElBanco).not.toHaveBeenCalled()
  })

  // El conteo está en el camino de la docente nueva: nunca un 500. Sin el dato, `total: null` y la pantalla deja el botón.
  it.each([new Error('x'), new TypeError('contarEnElBanco is not a function')])('si la cuenta falla (%s), 200 sin total y queda registrado', async (falla) => {
    contarEnElBanco.mockRejectedValue(falla)
    const res = await pedir('materia=11&solo=conteo')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ total: null })
    expect(captureRouteFailure).toHaveBeenCalledWith(falla, { endpoint: '/api/teacher/banco', operation: 'conteo' })
  })

  it('si falla leer quién mira, el conteo tampoco da 500', async () => {
    const falla = new Error('sin base')
    getTeacherViewer.mockRejectedValue(falla)
    const res = await pedir('materia=11&solo=conteo')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ total: null })
    expect(contarEnElBanco).not.toHaveBeenCalled()
    expect(captureRouteFailure).toHaveBeenCalledWith(falla, { endpoint: '/api/teacher/banco', operation: 'conteo' })
  })

  it('leer el banco entero sigue dando 500 si falla', async () => {
    leerBanco.mockRejectedValue(new Error('x'))
    expect((await pedir('materia=11')).status).toBe(500)
  })
})
