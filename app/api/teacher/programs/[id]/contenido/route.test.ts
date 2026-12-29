import { beforeEach, describe, expect, it, vi } from 'vitest'

const viewer = vi.fn()
const docente = vi.fn()
const contenido = vi.fn()
vi.mock('@/lib/auth-session', () => ({ getViewer: () => viewer() }))
vi.mock('@/lib/es-docente-server', () => ({ esDocenteEnLaBase: (id: string) => docente(id) }))
vi.mock('@/lib/contenido-de-la-materia-server', () => ({ contenidoDeLaMateria: (...a: unknown[]) => contenido(...a) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { GET } from './route'

const pedir = (id: string) => GET(new Request('http://x'), { params: Promise.resolve({ id }) })

describe('GET /api/teacher/programs/[id]/contenido (L43 · C553)', () => {
  beforeEach(() => {
    viewer.mockReset().mockResolvedValue({ id: 'docente-1', isGuest: false })
    docente.mockReset().mockResolvedValue(true)
    contenido.mockReset().mockResolvedValue({ tareas: 1, grupos: 1, alumnos: 2, modalidad: 'particular' })
  })

  it('devuelve las cuentas de la materia propia', async () => {
    const res = await pedir('7')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ tareas: 1, grupos: 1, alumnos: 2, modalidad: 'particular' })
    expect(contenido).toHaveBeenCalledWith(7, 'docente-1')
  })
  it('sin sesión, o invitado: 401', async () => {
    viewer.mockResolvedValue({ id: 'g', isGuest: true })
    expect((await pedir('7')).status).toBe(401)
    expect(contenido).not.toHaveBeenCalled()
  })
  it('un alumno: 403', async () => {
    docente.mockResolvedValue(false)
    expect((await pedir('7')).status).toBe(403)
    expect(contenido).not.toHaveBeenCalled()
  })
  it('un id que no es un número: 400', async () => {
    expect((await pedir('abc')).status).toBe(400)
  })
  it('ajena: 404', async () => {
    contenido.mockResolvedValue(null)
    expect((await pedir('7')).status).toBe(404)
  })
  it('si la cuenta falla: 500', async () => {
    contenido.mockRejectedValue(new Error('x'))
    expect((await pedir('7')).status).toBe(500)
  })
})
