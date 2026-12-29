// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AceptarInvitacion } from './aceptar-invitacion'
import { CUENTA, INSTITUCION as T } from '@/lib/textos'

const m = vi.hoisted(() => ({ update: vi.fn() }))
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} data-next-link="">{children}</a> }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ update: m.update }) }))

afterEach(() => {
  cleanup()
  m.update.mockReset()
  vi.unstubAllGlobals()
})

describe('LS118c · AceptarInvitacion', () => {
  it('el «listo» entra a una región viva que ya estaba montada', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ institucion: 'Escuela Norte' })))
    const { container } = render(<AceptarInvitacion token="t" />)
    const region = container.querySelector('[aria-live="polite"]') as HTMLElement
    expect(region.textContent).toBe('')
    // LS118c2 · Vacía, la región no ocupa lugar (sale del flujo) y no es el último hijo: en un `space-y` sumaría su margen.
    expect(region.className).toContain('empty:sr-only')
    expect(region.nextElementSibling).not.toBeNull()
    expect(screen.queryByText(T.unirse.listo('Escuela Norte'))).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: T.unirse.boton }))
    await waitFor(() => expect(region.textContent).toContain(T.unirse.listo('Escuela Norte')))
    expect(container.querySelector('[aria-live="polite"]')).toBe(region)
  })

  it('los errores siguen siendo alertas, afuera de la región cortés', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 410 })))
    const { container } = render(<AceptarInvitacion token="t" />)
    fireEvent.click(screen.getByRole('button', { name: T.unirse.boton }))
    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toBe(T.unirse.invalida.detalle)
    expect(container.querySelector('[aria-live="polite"]')?.contains(alerta)).toBe(false)
  })

  // El 403 sale de la ruta («cuenta_de_alumno») o antes, del proxy, si la sesión ya es de alumno: los dos dicen cómo seguir.
  it.each([
    ['la ruta', { error: 'cuenta_de_alumno' }],
    ['el proxy', { error: 'otro texto' }],
  ])('L10-2 · 403 de %s: dice que cambie de vista y vuelva al link, sin cambiar el rol', async (_, cuerpo) => {
    const fetch = vi.fn(async () => Response.json(cuerpo, { status: 403 }))
    vi.stubGlobal('fetch', fetch)
    render(<AceptarInvitacion token="t" />)
    fireEvent.click(screen.getByRole('button', { name: T.unirse.boton }))
    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toBe(T.unirse.comoAlumno(CUENTA.cambiar.aDocente.item))
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(m.update).not.toHaveBeenCalled()
  })

  it('CW2 · al sumarse llama a update() una vez, y con cursos el primer enlace es «Cursos del instituto»', async () => {
    m.update.mockResolvedValue(null)
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ institucion: 'Instituto Ejemplo', cursos: true })))
    const { container } = render(<AceptarInvitacion token="t" />)
    fireEvent.click(screen.getByRole('button', { name: T.unirse.boton }))
    await waitFor(() => expect(container.querySelectorAll('a')).toHaveLength(2))
    expect(m.update).toHaveBeenCalledTimes(1)
    // Sin argumento, update() de Auth.js v5 hace un GET y el JWT queda viejo (hooks/use-refrescar-sesion.ts): tiene que llevar {}.
    expect(m.update).toHaveBeenCalledWith({})
    const enlaces = [...container.querySelectorAll('a')]
    expect(enlaces[0].textContent).toBe(T.unirse.armarPrimerCurso)
    expect(enlaces[0].getAttribute('href')).toBe('/teacher/institucion/cursos')
    expect(enlaces[1].textContent).toBe(T.unirse.irAlPanel)
    expect(enlaces[1].getAttribute('href')).toBe('/teacher')
  })

  it('CW2 · sin cursos, un solo enlace, «Ir a mi panel», como antes', async () => {
    m.update.mockResolvedValue(null)
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ institucion: 'Instituto Ejemplo', cursos: false })))
    const { container } = render(<AceptarInvitacion token="t" />)
    fireEvent.click(screen.getByRole('button', { name: T.unirse.boton }))
    await waitFor(() => expect(container.querySelectorAll('a')).toHaveLength(1))
    expect(container.querySelector('a')?.textContent).toBe(T.unirse.irAlPanel)
    expect(m.update).toHaveBeenCalledTimes(1)
  })

  it('CW2 · si update() falla, igual muestra que se sumó', async () => {
    m.update.mockRejectedValue(new Error('x'))
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ institucion: 'Instituto Ejemplo' })))
    const { container } = render(<AceptarInvitacion token="t" />)
    fireEvent.click(screen.getByRole('button', { name: T.unirse.boton }))
    await waitFor(() => expect(container.textContent).toContain(T.unirse.listo('Instituto Ejemplo')))
  })

  it('CW2 · una respuesta no ok no llama a update()', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 409 })))
    render(<AceptarInvitacion token="t" />)
    fireEvent.click(screen.getByRole('button', { name: T.unirse.boton }))
    await screen.findByRole('alert')
    expect(m.update).not.toHaveBeenCalled()
  })

  it('CW7 · con nombre dibuja el h1 y la privacidad; al sumarse quedan solo el aviso (h1) y los enlaces', async () => {
    m.update.mockResolvedValue(null)
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ institucion: 'Instituto Ejemplo', cursos: true })))
    const { container } = render(<AceptarInvitacion token="t" nombre="Instituto Ejemplo" />)
    expect(container.querySelector('h1')?.textContent).toBe(T.unirse.titulo('Instituto Ejemplo'))
    expect(screen.getByText(T.unirse.detalle)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: T.unirse.boton }))
    await waitFor(() => expect(container.querySelectorAll('a')).toHaveLength(2))
    const titulos = container.querySelectorAll('h1')
    expect(titulos).toHaveLength(1)
    expect(titulos[0].textContent).toBe(T.unirse.listo('Instituto Ejemplo'))
    expect(titulos[0].closest('[data-aviso-union]')).not.toBeNull()
    expect(screen.queryByText(T.unirse.detalle)).toBeNull()
  })

  it('CW7 · los enlaces son comunes (navegación completa): el caparazón se vuelve a leer con el rol nuevo', async () => {
    m.update.mockResolvedValue(null)
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ institucion: 'Instituto Ejemplo', cursos: true })))
    const { container } = render(<AceptarInvitacion token="t" />)
    fireEvent.click(screen.getByRole('button', { name: T.unirse.boton }))
    await waitFor(() => expect(container.querySelectorAll('a')).toHaveLength(2))
    // Sin nombre no hay encabezado previo, pero al sumarse el h1 existe igual.
    expect(container.querySelectorAll('h1')).toHaveLength(1)
    // Ninguno es un `Link` de next/link (mockeado arriba con una marca): son <a href> comunes.
    expect(container.querySelectorAll('a[data-next-link]')).toHaveLength(0)
  })

  it('CW7 · al sumarse el foco pasa al h1 del aviso (tabIndex -1)', async () => {
    m.update.mockResolvedValue(null)
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ institucion: 'Instituto Ejemplo' })))
    const { container } = render(<AceptarInvitacion token="t" />)
    fireEvent.click(screen.getByRole('button', { name: T.unirse.boton }))
    await waitFor(() => expect(container.querySelector('h1')).not.toBeNull())
    const h1 = container.querySelector('h1') as HTMLElement
    expect(h1.getAttribute('tabindex')).toBe('-1')
    await waitFor(() => expect(document.activeElement).toBe(h1))
  })
})

describe('L46 · C581 · después de «Sumarme»', () => {
  it('dice «Listo, ya sos docente de …» y ofrece «Armar mi primer curso» como principal', async () => {
    m.update.mockResolvedValue(null)
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ institucion: 'Instituto Ejemplo', cursos: true })))
    const { container } = render(<AceptarInvitacion token="t" />)
    fireEvent.click(screen.getByRole('button', { name: T.unirse.boton }))
    await waitFor(() => expect(container.querySelector('h1')?.textContent).toBe('Listo, ya sos docente de Instituto Ejemplo.'))
    const principal = screen.getByRole('link', { name: 'Armar mi primer curso' })
    expect(principal.getAttribute('href')).toBe('/teacher/institucion/cursos')
  })
})
