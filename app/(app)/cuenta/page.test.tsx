// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import MiCuentaPage from './page'

const getTeacherViewer = vi.fn()
const getViewer = vi.fn()
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: () => getTeacherViewer(), getViewer: () => getViewer() }))
vi.mock('@/lib/db', () => ({ sql: async () => [{ name: 'Irina Ejemplo', email: 'irina@x.com' }] }))
const redirect = vi.fn((destino: string) => {
  throw new Error(`REDIRECT ${destino}`)
})
vi.mock('next/navigation', () => ({ redirect: (d: string) => redirect(d), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
const miInstitucion = vi.fn()
vi.mock('@/lib/instituciones-server', async (original) => ({ ...(await original<typeof import('@/lib/instituciones-server')>()), miInstitucion: (...a: unknown[]) => miInstitucion(...a) }))
const cursosDisponibles = vi.fn()
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: () => cursosDisponibles() }))
const leerTuPlan = vi.fn()
vi.mock('@/lib/tu-plan-server', () => ({ leerTuPlan: (...a: unknown[]) => leerTuPlan(...a) }))
const fallo = vi.fn()
vi.mock('@/lib/observability', () => ({ captureRouteFailure: (...a: unknown[]) => fallo(...a) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'authenticated', update: vi.fn() }) }))

beforeEach(() => {
  delete process.env.ADMIN_EMAILS
  getViewer.mockResolvedValue({ id: 'd1', isGuest: false })
  miInstitucion.mockResolvedValue(null)
  cursosDisponibles.mockResolvedValue(false)
  leerTuPlan.mockResolvedValue({ plan: null, enRevision: false })
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const docente = { id: 'd1', role: 'DOCENTE', isGuest: false, displayName: 'Irina Ejemplo', email: 'irina@x.com' }

describe('/cuenta · «Mi cuenta» (AT1)', () => {
  it.each([[null], [{ id: 'guest_1', isGuest: true }]])('sin cuenta (%j) vuelve al inicio', async (viewer) => {
    getViewer.mockResolvedValue(viewer)
    await expect(MiCuentaPage()).rejects.toThrow('REDIRECT /')
  })

  it('EQE2.2: el alumno ve sus datos y «Borrar mi cuenta», y nada de avisos ni planes de docente', async () => {
    getTeacherViewer.mockResolvedValue(null)
    render(await MiCuentaPage())
    expect((screen.getByLabelText('Tu nombre') as HTMLInputElement).value).toBe('Irina Ejemplo')
    expect((screen.getByLabelText('Email') as HTMLInputElement).readOnly).toBe(true)
    expect(screen.getByRole('link', { name: /^Borrar mi cuenta/ }).getAttribute('href')).toBe('/cuenta/borrar')
    expect(document.querySelector('a[href="/cuenta/avisos"]')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Usar mi cuenta como alumno' })).toBeNull()
    expect(miInstitucion).not.toHaveBeenCalled()
  })

  it('EQE2.2: el docente también ve sus datos y «Borrar mi cuenta»', async () => {
    getTeacherViewer.mockResolvedValue(docente)
    render(await MiCuentaPage())
    expect(screen.getByLabelText('Tu nombre')).toBeTruthy()
    expect(screen.getByRole('link', { name: /^Borrar mi cuenta/ })).toBeTruthy()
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

  it('K14: «Tu plan» con el vencimiento y cómo renovar; con un pago en revisión lo dice y no invita a pagar de nuevo', async () => {
    getTeacherViewer.mockResolvedValue(docente)
    const plan = { titulo: 'Plan Particular · 1 bloque', lineas: ['3 de 10 alumnos', 'Vence el 22/12'], accion: { texto: 'Renovar', href: '/precios' } }
    leerTuPlan.mockResolvedValue({ plan, enRevision: false })
    render(await MiCuentaPage())
    expect(screen.getByRole('heading', { level: 2, name: 'Tu plan' })).toBeTruthy()
    expect(screen.getByText('Vence el 22/12')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Renovar' }).getAttribute('href')).toBe('/precios')
    cleanup()
    leerTuPlan.mockResolvedValue({ plan, enRevision: true })
    render(await MiCuentaPage())
    expect(screen.getByText(/^Tu pago está en revisión/)).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Renovar' })).toBeNull()
  })

  it('K14: si el plan no se puede leer, la cuenta se ve igual; y el alumno no lo consulta', async () => {
    getTeacherViewer.mockResolvedValue(docente)
    leerTuPlan.mockRejectedValue(new Error('base caída'))
    render(await MiCuentaPage())
    expect(screen.queryByRole('heading', { name: 'Tu plan' })).toBeNull()
    expect(screen.getByRole('link', { name: /^Mails que recibís/ })).toBeTruthy()
    cleanup()
    leerTuPlan.mockClear()
    getTeacherViewer.mockResolvedValue(null)
    render(await MiCuentaPage())
    expect(leerTuPlan).not.toHaveBeenCalled()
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

describe('/cuenta · BZ5 · «Cursos del instituto»', () => {
  it('la docente de un instituto, con los cursos disponibles, ve la fila con su nombre y su detalle nuevos', async () => {
    getTeacherViewer.mockResolvedValue(docente)
    miInstitucion.mockResolvedValue({ id: 1, nombre: 'Instituto Demo', rol: 'docente' })
    cursosDisponibles.mockResolvedValue(true)
    render(await MiCuentaPage())
    const fila = screen.getByRole('link', { name: /^Cursos del instituto/ })
    expect(fila.getAttribute('href')).toBe('/teacher/institucion/cursos')
    expect(fila.textContent).toContain('Armá un curso con link para tus alumnos y mirá a quienes comparten su avance.')
  })

  it('E11: la coordinación ve las dos filas, la de la coordinación y la de sus cursos', async () => {
    getTeacherViewer.mockResolvedValue(docente)
    miInstitucion.mockResolvedValue({ id: 1, nombre: 'Instituto Demo', rol: 'coordinacion' })
    cursosDisponibles.mockResolvedValue(true)
    render(await MiCuentaPage())
    expect(document.querySelector('a[href="/teacher/institucion"]')).not.toBeNull()
    expect(document.querySelector('a[href="/teacher/institucion/cursos"]')).not.toBeNull()
  })

  it('sin los cursos disponibles, o sin instituto, no hay fila', async () => {
    getTeacherViewer.mockResolvedValue(docente)
    miInstitucion.mockResolvedValue({ id: 1, nombre: 'Instituto Demo', rol: 'docente' })
    render(await MiCuentaPage())
    expect(document.querySelector('a[href="/teacher/institucion/cursos"]')).toBeNull()
    cleanup()
    cursosDisponibles.mockResolvedValue(true)
    miInstitucion.mockResolvedValue(null)
    render(await MiCuentaPage())
    expect(document.querySelector('a[href="/teacher/institucion/cursos"]')).toBeNull()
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
