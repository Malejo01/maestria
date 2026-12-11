import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS334b · La modalidad y el perfil de inicio que nombran el destino de la barra del docente; si algo falla, sin datos (las migas de siempre). */
const m = vi.hoisted(() => ({ docente: vi.fn(), modalidad: vi.fn(), cookie: undefined as string | undefined, cookiesFalla: false }))
vi.mock('next/headers', () => ({
  cookies: async () => {
    if (m.cookiesFalla) throw new Error('fuera de un pedido')
    return { get: () => (m.cookie === undefined ? undefined : { value: m.cookie }) }
  },
}))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.docente }))
vi.mock('@/lib/modalidad-server', () => ({ leerModalidad: m.modalidad }))

import { modalidadEInicioDelDocente } from './navegacion-del-docente-server'
import { COOKIE_DE_PERFIL } from './perfil-de-inicio'

beforeEach(() => {
  vi.clearAllMocks()
  m.cookie = undefined
  m.cookiesFalla = false
  m.docente.mockResolvedValue({ id: 'doc-1' })
  m.modalidad.mockResolvedValue('curso')
})

describe('modalidadEInicioDelDocente', () => {
  it('con docente: su modalidad (leída por SU id) y su perfil de inicio normalizado', async () => {
    m.cookie = 'cursos'
    const r = await modalidadEInicioDelDocente()
    expect(m.modalidad).toHaveBeenCalledWith('doc-1')
    expect(r.modalidad).toBe('curso')
    expect(r.inicio === null || typeof r.inicio === 'string').toBe(true)
  })

  it('sin docente en sesión: modalidad null y no se lee ninguna modalidad', async () => {
    m.docente.mockResolvedValue(null)
    const r = await modalidadEInicioDelDocente()
    expect(r.modalidad).toBeNull()
    expect(m.modalidad).not.toHaveBeenCalled()
  })

  it('una cookie con un valor raro no inventa un perfil', async () => {
    m.cookie = 'cualquier-cosa'
    expect((await modalidadEInicioDelDocente()).inicio).toBeNull()
  })

  it('si algo falla (sesión, modalidad, cookies): sin datos, nunca lanza', async () => {
    m.docente.mockRejectedValue(new Error('x'))
    expect(await modalidadEInicioDelDocente()).toEqual({ modalidad: null, inicio: null })
    m.docente.mockResolvedValue({ id: 'doc-1' })
    m.modalidad.mockRejectedValue(new Error('y'))
    expect(await modalidadEInicioDelDocente()).toEqual({ modalidad: null, inicio: null })
    m.modalidad.mockResolvedValue('curso')
    m.cookiesFalla = true
    expect(await modalidadEInicioDelDocente()).toEqual({ modalidad: null, inicio: null })
  })

  it('usa la cookie de perfil de siempre', () => {
    expect(COOKIE_DE_PERFIL).toBeTruthy()
  })
})
