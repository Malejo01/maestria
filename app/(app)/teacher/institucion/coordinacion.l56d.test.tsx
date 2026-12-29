// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

/** L56 (C678) · La tarjeta del portal dice cuántas materias hay y cuántas le pidieron. Datos ficticios. */
const m = vi.hoisted(() => ({ portal: vi.fn(), materias: vi.fn() }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND') }, useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'localhost:3100' }) }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'coord' }) }))
vi.mock('@/lib/instituciones', async (original) => ({ ...(await original<typeof import('@/lib/instituciones')>()), institucionesActivas: () => true }))
vi.mock('@/lib/instituciones-server', () => ({ vistaDeCoordinacion: async () => ({ institucion: { id: 9, nombre: 'Instituto Demo' }, cursos: [], totales: { alumnos: 0, entregas: 0 }, temasFlojos: [] }), docentesDeLaInstitucion: async () => [], invitacionesPendientes: async () => [] }))
vi.mock('@/lib/portal-de-la-coordinacion-server', () => ({ portalDeLaCoordinacion: m.portal, materiasDelPortal: m.materias }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => false, cursosDeLaDocente: async () => [] }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import Pagina from './page'
import { PORTAL_DE_LA_COORDINACION as T } from '@/lib/textos'

beforeEach(() => {
  m.portal.mockResolvedValue({ publicado: true, slug: 'instituto-demo' })
  m.materias.mockResolvedValue({ publicadas: 4, pedidas: 2 })
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const tarjeta = async () => {
  render(await Pagina())
  return screen.getByRole('region', { name: T.titulo }).textContent
}

describe('/teacher/institucion · C678', () => {
  it('las publicadas y las pedidas', async () => {
    expect(await tarjeta()).toContain('4 materias publicadas · 2 pedidas, en revisión')
    expect(m.materias).toHaveBeenCalledWith(9)
  })
  it('sin pedidos no los nombra, y en singular', async () => {
    m.materias.mockResolvedValue({ publicadas: 1, pedidas: 0 })
    const texto = await tarjeta()
    expect(texto).toContain('1 materia publicada')
    expect(texto).not.toContain('pedida')
  })
  it('una sola pedida', async () => {
    m.materias.mockResolvedValue({ publicadas: 0, pedidas: 1 })
    expect(await tarjeta()).toContain('0 materias publicadas · 1 pedida, en revisión')
  })
  it('si no se pudo contar, la tarjeta sin la línea', async () => {
    m.materias.mockResolvedValue(null)
    const texto = await tarjeta()
    expect(texto).toContain('/i/instituto-demo')
    expect(texto).not.toContain('publicada')
  })
  it('con el portal apagado no se cuenta', async () => {
    m.portal.mockResolvedValue({ publicado: false })
    await tarjeta()
    expect(m.materias).not.toHaveBeenCalled()
  })
})
