import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  activas: vi.fn(),
  getViewer: vi.fn(),
  puede: vi.fn(),
  rol: vi.fn(),
  invitacion: vi.fn(),
  captura: vi.fn(),
  mia: vi.fn(),
  cursos: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.getViewer }))
vi.mock('@/lib/instituciones', () => ({ institucionesActivas: m.activas }))
vi.mock('@/lib/instituciones-server', () => ({ institucionDeLaInvitacion: m.invitacion, puedeSumarseComoDocente: m.puede, rolDeLaCuenta: m.rol, miInstitucion: m.mia }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.cursos }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captura }))
vi.mock('next/navigation', () => ({ notFound: m.notFound }))
vi.mock('@/components/institucion/aceptar-invitacion', () => ({
  AceptarInvitacion: ({ nombre }: { nombre?: string }) => `nombre=${nombre}`,
}))

import { renderToStaticMarkup } from 'react-dom/server'
import Pagina from './page'
import { INSTITUCION as T } from '@/lib/textos'

const params = Promise.resolve({ token: 'T'.repeat(43) })

beforeEach(() => {
  vi.clearAllMocks()
  m.activas.mockReturnValue(true)
  m.getViewer.mockResolvedValue({ id: 'stg-cw2-nueva', isGuest: false })
  m.puede.mockResolvedValue(true)
  m.rol.mockResolvedValue(null)
  m.invitacion.mockResolvedValue({ nombre: 'Instituto Ejemplo' })
  m.mia.mockResolvedValue(null)
  m.cursos.mockResolvedValue(true)
})

describe('/teacher/institucion/unirse/[token] (CW2)', () => {
  it('con rol NULL (o DOCENTE): muestra el título de la invitación', async () => {
    const html = renderToStaticMarkup(await Pagina({ params }))
    // CW7 · El encabezado lo dibuja AceptarInvitacion (que lo reemplaza al sumarse): la página le pasa el nombre.
    expect(html).toContain('nombre=Instituto Ejemplo')
  })

  it('con ALUMNO y una invitación vigente (CX2): título y detalle nuevo, sin «Sumarme»', async () => {
    m.puede.mockResolvedValue(false)
    m.rol.mockResolvedValue('ALUMNO')
    const html = renderToStaticMarkup(await Pagina({ params }))
    expect(html).toContain('Te invitaron a Instituto Ejemplo')
    expect(html).toContain(T.unirse.comoAlumno('Cambiar mi cuenta a docente'))
    expect(html).not.toContain(T.unirse.boton)
    expect(html).not.toContain('nombre=')
  })

  it('con ALUMNO y el link malo (CX2): «ya no sirve»', async () => {
    m.puede.mockResolvedValue(false)
    m.rol.mockResolvedValue('ALUMNO')
    m.invitacion.mockResolvedValue(null)
    expect(renderToStaticMarkup(await Pagina({ params }))).toContain(T.unirse.invalida.titulo)
  })

  it('una cuenta que ni puede sumarse ni es de alumno: 404', async () => {
    m.puede.mockResolvedValue(false)
    m.rol.mockResolvedValue(null)
    await expect(Pagina({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.invitacion).not.toHaveBeenCalled()
  })

  it('si la base falla al ver el rol: 404 y el error queda registrado', async () => {
    const error = new Error('base caída')
    m.puede.mockRejectedValue(error)
    await expect(Pagina({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.captura).toHaveBeenCalledWith(error, expect.objectContaining({ operation: 'GET' }))
    expect(m.invitacion).not.toHaveBeenCalled()
  })

  it('invitado, sin sesión o sin válvula: 404', async () => {
    m.getViewer.mockResolvedValue({ id: 'g', isGuest: true })
    await expect(Pagina({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    m.getViewer.mockResolvedValue(null)
    await expect(Pagina({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    m.activas.mockReturnValue(false)
    await expect(Pagina({ params })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('un link que no sirve muestra «ya no sirve», no un 404', async () => {
    m.invitacion.mockResolvedValue(null)
    const html = renderToStaticMarkup(await Pagina({ params }))
    expect(html).toContain(T.unirse.invalida.titulo)
    // Sin callejón: una cuenta sin rol tiene un camino a «/».
    expect(html).toMatch(/<a[^>]*href="\/"[^>]*>Ir al inicio<\/a>/)
  })

  it('DE4: con la base caída al leer la invitación: «ya no sirve», registrado una vez, sin lanzar', async () => {
    const error = new Error('base caída')
    m.invitacion.mockRejectedValue(error)
    const html = renderToStaticMarkup(await Pagina({ params }))
    expect(html).toContain(T.unirse.invalida.titulo)
    expect(m.captura).toHaveBeenCalledTimes(1)
    expect(m.captura).toHaveBeenCalledWith(error, expect.objectContaining({ operation: 'invitacion' }))
  })
})

describe('L46 · C582 · la invitación usada, cuando la docente ya es miembro', () => {
  beforeEach(() => m.invitacion.mockResolvedValue(null))

  it('ve lo mismo que después de «Sumarme»', async () => {
    m.mia.mockResolvedValue({ id: 1, nombre: 'Instituto Ejemplo', rol: 'docente' })
    const html = renderToStaticMarkup(await Pagina({ params }))
    expect(html).toContain(T.unirse.listo('Instituto Ejemplo'))
    expect(html).toContain('href="/teacher/institucion/cursos"')
    expect(html).not.toContain(T.unirse.invalida.titulo)
  })

  it('L57 · quien coordina y vuelve a su invitación usada lee que ya está, como la docente', async () => {
    m.mia.mockResolvedValue({ id: 1, nombre: 'Instituto Ejemplo', rol: 'coordinacion' })
    expect(renderToStaticMarkup(await Pagina({ params }))).toContain(T.unirse.coordinacion.listo('Instituto Ejemplo'))
  })

  it('si la base falla al mirar la membresía: «ya no sirve», registrado, sin lanzar', async () => {
    m.mia.mockRejectedValue(new Error('base caída'))
    expect(renderToStaticMarkup(await Pagina({ params }))).toContain(T.unirse.invalida.titulo)
    expect(m.captura).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ operation: 'membresia' }))
  })
})
