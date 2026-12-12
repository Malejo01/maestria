// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import MiCuentaPage from './page'

const getTeacherViewer = vi.fn()
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: () => getTeacherViewer() }))
const redirect = vi.fn((destino: string) => {
  throw new Error(`REDIRECT ${destino}`)
})
vi.mock('next/navigation', () => ({ redirect: (d: string) => redirect(d), useRouter: () => ({ push: vi.fn() }) }))
const miInstitucion = vi.fn()
vi.mock('@/lib/instituciones-server', async (original) => ({ ...(await original<typeof import('@/lib/instituciones-server')>()), miInstitucion: (...a: unknown[]) => miInstitucion(...a) }))
const fallo = vi.fn()
vi.mock('@/lib/observability', () => ({ captureRouteFailure: (...a: unknown[]) => fallo(...a) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'authenticated', update: vi.fn() }) }))

beforeEach(() => {
  delete process.env.ADMIN_EMAILS
  miInstitucion.mockResolvedValue(null)
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const docente = { id: 'd1', role: 'DOCENTE', isGuest: false, displayName: 'Irina Ejemplo', email: 'irina@x.com' }

describe('/cuenta · «Mi cuenta» (AT1)', () => {
  it('quien no es docente vuelve al inicio', async () => {
    getTeacherViewer.mockResolvedValue(null)
    await expect(MiCuentaPage()).rejects.toThrow('REDIRECT /')
  })

  it('junta lo que salió del menú: Cómo das clases, Mails que recibís y Novedades, más el cambio de rol', async () => {
    getTeacherViewer.mockResolvedValue(docente)
    render(await MiCuentaPage())
    expect(screen.getByRole('heading', { level: 1, name: 'Mi cuenta' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /^Cómo das clases/ }).getAttribute('href')).toBe('/teacher?comoDasClases=1')
    expect(screen.getByRole('link', { name: /^Mails que recibís/ }).getAttribute('href')).toBe('/cuenta/avisos')
    expect(screen.getByRole('link', { name: /^Novedades/ }).getAttribute('href')).toBe('/novedades')
    expect(screen.getByRole('button', { name: 'Usar mi cuenta como alumno' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Volver a mi panel' }).getAttribute('href')).toBe('/teacher')
  })

  it('«Administración» sólo para la lista de admin', async () => {
    getTeacherViewer.mockResolvedValue(docente)
    render(await MiCuentaPage())
    expect(document.querySelector('a[href="/admin"]')).toBeNull()
    cleanup()
    process.env.ADMIN_EMAILS = 'irina@x.com'
    render(await MiCuentaPage())
    expect(screen.getByRole('link', { name: /^Administración/ }).getAttribute('href')).toBe('/admin')
  })
})

describe('/cuenta · LS497 · la institución es opcional', () => {
  it('si la lectura de la institución falla, la cuenta se ve entera sin el renglón de coordinación y el fallo se avisa', async () => {
    getTeacherViewer.mockResolvedValue(docente)
    miInstitucion.mockRejectedValue(new Error('la base se cayó'))
    render(await MiCuentaPage())
    expect(screen.getByRole('heading', { level: 1, name: 'Mi cuenta' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /^Mails que recibís/ })).toBeTruthy()
    expect(document.querySelector('a[href="/teacher/institucion"]')).toBeNull()
    expect(fallo).toHaveBeenCalledTimes(1)
  })

  it('con la institución leída, el renglón de coordinación sigue apareciendo', async () => {
    getTeacherViewer.mockResolvedValue(docente)
    miInstitucion.mockResolvedValue({ id: 1, nombre: 'Escuela', rol: 'coordinacion' })
    render(await MiCuentaPage())
    expect(document.querySelector('a[href="/teacher/institucion"]')).not.toBeNull()
  })
})
