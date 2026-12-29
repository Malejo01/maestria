// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** C605 · La coordinación llega a su portal desde su pantalla. Datos ficticios. */
const m = vi.hoisted(() => ({ vista: vi.fn(), portal: vi.fn() }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND') }, useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'localhost:3100', 'x-forwarded-proto': 'http' }) }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'coord' }) }))
vi.mock('@/lib/instituciones', async (original) => ({ ...(await original<typeof import('@/lib/instituciones')>()), institucionesActivas: () => true }))
vi.mock('@/lib/instituciones-server', () => ({ vistaDeCoordinacion: m.vista, docentesDeLaInstitucion: async () => [], invitacionesPendientes: async () => [] }))
vi.mock('@/lib/portal-de-la-coordinacion-server', () => ({ portalDeLaCoordinacion: m.portal, materiasDelPortal: async () => null }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => false, cursosDeLaDocente: async () => [] }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import Pagina from './page'
import { LEGAL_CONTACT_EMAIL } from '@/lib/legal-config'
import { PORTAL_DE_LA_COORDINACION as T } from '@/lib/textos'

const copiar = vi.fn(async () => {})
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', '')
  m.vista.mockResolvedValue({ institucion: { id: 9, nombre: 'Instituto Demo' }, cursos: [], totales: { alumnos: 0, entregas: 0 }, temasFlojos: [] })
  m.portal.mockResolvedValue({ publicado: true, slug: 'instituto-demo' })
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: copiar } })
  Object.defineProperty(navigator, 'share', { configurable: true, value: vi.fn() })
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllEnvs()
})

const tarjeta = () => screen.getByRole('region', { name: T.titulo })

describe('/teacher/institucion · C605', () => {
  it('con el portal publicado: la dirección, copiar y verlo como un alumno, antes de los grupos', async () => {
    render(await Pagina())
    expect(m.portal).toHaveBeenCalledWith(9)
    expect(tarjeta().textContent).toContain('http://localhost:3100/i/instituto-demo')
    expect(screen.getByRole('link', { name: T.verComoAlumno }).getAttribute('href')).toBe('/i/instituto-demo')
    expect(Boolean(tarjeta().compareDocumentPosition(screen.getByRole('heading', { name: 'Grupos del instituto' })) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)
  })

  it('«Copiar el link» copia, sin abrir la hoja de compartir', async () => {
    render(await Pagina())
    fireEvent.click(screen.getByRole('button', { name: T.copiar }))
    await waitFor(() => expect(copiar).toHaveBeenCalledWith(`${window.location.origin}/i/instituto-demo`))
    expect(navigator.share).not.toHaveBeenCalled()
  })

  it('apagado: lo dice, con dónde escribir, y sin link ni botón', async () => {
    m.portal.mockResolvedValue({ publicado: false })
    render(await Pagina())
    expect(tarjeta().textContent).toContain('Tu portal todavía no está publicado. Escribinos para activarlo.')
    expect(screen.getByRole('link', { name: LEGAL_CONTACT_EMAIL }).getAttribute('href')).toBe(`mailto:${LEGAL_CONTACT_EMAIL}`)
    expect(screen.queryByRole('button', { name: T.copiar })).toBeNull()
    expect(screen.queryByRole('link', { name: T.verComoAlumno })).toBeNull()
  })

  it('si no se pudo leer, no hay tarjeta (no se afirma que esté apagado)', async () => {
    m.portal.mockResolvedValue(null)
    render(await Pagina())
    expect(screen.queryByRole('region', { name: T.titulo })).toBeNull()
  })

  it('quien no es la coordinación no la ve: la página no existe', async () => {
    m.vista.mockResolvedValue(null)
    await expect(Pagina()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.portal).not.toHaveBeenCalled()
  })
})
