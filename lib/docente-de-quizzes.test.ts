import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getViewer, getTeacherViewer } = vi.hoisted(() => ({ getViewer: vi.fn(), getTeacherViewer: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer, getTeacherViewer }))

import { leerDocente } from './docente-de-quizzes'

beforeEach(() => vi.clearAllMocks())

describe('leerDocente', () => {
  it('sin sesión o con invitado: sin sesión y sin leer el rol', async () => {
    getViewer.mockResolvedValue(null)
    expect(await leerDocente()).toEqual({ teacher: null, haySesion: false })
    getViewer.mockResolvedValue({ id: 'g', isGuest: true })
    expect(await leerDocente()).toEqual({ teacher: null, haySesion: false })
    expect(getTeacherViewer).not.toHaveBeenCalled()
  })

  it('con sesión de alguien que no es docente: hay sesión pero no docente (403, no 401)', async () => {
    getViewer.mockResolvedValue({ id: 'a', isGuest: false })
    getTeacherViewer.mockResolvedValue(null)
    expect(await leerDocente()).toEqual({ teacher: null, haySesion: true })
  })

  it('con un docente: lo devuelve', async () => {
    getViewer.mockResolvedValue({ id: 'd', isGuest: false })
    getTeacherViewer.mockResolvedValue({ id: 'd' })
    expect(await leerDocente()).toEqual({ teacher: { id: 'd' }, haySesion: true })
  })
})
