// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { InvitarDocente, origenDelLink } from './invitar-docente'
import { INSTITUCION } from '@/lib/textos'

const T = INSTITUCION.invitar

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('InvitarDocente · LS118b · la región viva existe antes del link', () => {
  it('la región `aria-live` está desde el primer render, vacía, y el link entra en ese mismo nodo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ token: 'abc', venceEl: '2026-12-20T12:00:00.000Z' }), { status: 200 })))
    const { container } = render(<InvitarDocente />)
    const region = container.querySelector('[aria-live="polite"]') as HTMLElement
    expect(region).toBeTruthy()
    expect(region.textContent).toBe('')
    // LS118b2 · Tailwind 4 pone el margen del `space-y` en todo hijo que no es el último: una región vacía y última se lo sumaría al hermano anterior. El contenedor usa flex + gap (la región absoluta no cuenta).
    expect(region.parentElement?.className).not.toMatch(/space-y/)
    expect(region.parentElement?.className).toMatch(/flex-col/)
    fireEvent.click(screen.getByRole('button', { name: T.boton }))
    expect(await screen.findByText(T.listo)).toBeTruthy()
    expect(container.querySelector('[aria-live="polite"]')).toBe(region)
    expect(region.textContent).toContain(T.listo)
  })
})

describe('InvitarDocente · CW1 · el endpoint y el id del título', () => {
  it('sin props usa la ruta de la coordinación; con `endpoint`, la que se le da', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ token: 'abc', venceEl: '2026-12-20T12:00:00.000Z' }), { status: 200 }))
    vi.stubGlobal('fetch', f)
    const { unmount } = render(<InvitarDocente />)
    fireEvent.click(screen.getByRole('button', { name: T.boton }))
    await screen.findByText(T.listo)
    expect(f).toHaveBeenCalledWith('/api/teacher/institucion/invitaciones', { method: 'POST' })
    unmount()
    f.mockClear()
    const { container } = render(<InvitarDocente endpoint="/api/x" idDelTitulo="otro-titulo" />)
    expect(container.querySelector('section')?.getAttribute('aria-labelledby')).toBe('otro-titulo')
    expect(container.querySelector('#otro-titulo')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: T.boton }))
    await screen.findByText(T.listo)
    expect(f).toHaveBeenCalledWith('/api/x', { method: 'POST' })
  })
})

describe('InvitarDocente · CW7 · alGenerar', () => {
  it('se llama una vez después de un POST que salió bien, y no si falla o llega al tope', async () => {
    const alGenerar = vi.fn()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ token: 'abc', venceEl: '2026-12-20T12:00:00.000Z' }), { status: 200 })))
    const { unmount } = render(<InvitarDocente alGenerar={alGenerar} />)
    fireEvent.click(screen.getByRole('button', { name: T.boton }))
    await screen.findByText(T.listo)
    expect(alGenerar).toHaveBeenCalledTimes(1)
    unmount()
    alGenerar.mockClear()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ codigo: 'tope' }), { status: 409 })))
    render(<InvitarDocente alGenerar={alGenerar} />)
    fireEvent.click(screen.getByRole('button', { name: T.boton }))
    await screen.findByText(T.tope)
    expect(alGenerar).not.toHaveBeenCalled()
  })
})

describe('InvitarDocente · DE3 · el origen del link', () => {
  const respuesta = () => vi.fn(async () => new Response(JSON.stringify({ token: 'abc', venceEl: '2026-12-20T12:00:00.000Z' }), { status: 200 }))
  it('con `origen` arma el link con ese origen', async () => {
    vi.stubGlobal('fetch', respuesta())
    render(<InvitarDocente origen="https://ejemplo.test" />)
    fireEvent.click(screen.getByRole('button', { name: T.boton }))
    await screen.findByText(T.listo)
    expect(screen.getByDisplayValue('https://ejemplo.test/teacher/institucion/unirse/abc')).toBeTruthy()
  })
  it('sin `origen` usa el de la ventana', async () => {
    vi.stubGlobal('fetch', respuesta())
    render(<InvitarDocente />)
    fireEvent.click(screen.getByRole('button', { name: T.boton }))
    await screen.findByText(T.listo)
    expect(screen.getByDisplayValue(`${window.location.origin}/teacher/institucion/unirse/abc`)).toBeTruthy()
  })
})

describe('origenDelLink · DE3', () => {
  it('localhost con la página en otro host: el de la ventana', () => {
    expect(origenDelLink('http://localhost', 'https://preview.vercel.app')).toBe('https://preview.vercel.app')
  })
  it('https: el que llega', () => {
    expect(origenDelLink('https://ejemplo.test', 'https://preview.vercel.app')).toBe('https://ejemplo.test')
  })
  it('localhost con la página en localhost: localhost', () => {
    expect(origenDelLink('http://localhost:3000', 'http://localhost:3000')).toBe('http://localhost:3000')
  })
  it('sin origen: el de la ventana', () => {
    expect(origenDelLink(undefined, 'http://localhost:3000')).toBe('http://localhost:3000')
  })
})

describe('InvitarDocente · DE3 · el foco', () => {
  it('cuando el link llega, el foco va al campo, con el texto seleccionado', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ token: 'abc', venceEl: '2026-12-20T12:00:00.000Z' }), { status: 200 })))
    render(<InvitarDocente origen="https://ejemplo.test" />)
    fireEvent.click(screen.getByRole('button', { name: T.boton }))
    const campo = (await screen.findByDisplayValue(/unirse\/abc$/)) as HTMLInputElement
    await waitFor(() => expect(document.activeElement).toBe(campo))
    expect(campo.selectionEnd! - campo.selectionStart!).toBe(campo.value.length)
  })
})

describe('InvitarDocente · L37 (C514) copiar y el foco', () => {
  it('si copiar falla, lo dice y deja el link seleccionado; al copiar bien, el aviso se va', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ token: 'abc', venceEl: '2026-12-20T12:00:00.000Z' }), { status: 200 })))
    const writeText = vi.fn().mockRejectedValueOnce(new Error('no')).mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    render(<InvitarDocente origen="https://ejemplo.test" />)
    fireEvent.click(screen.getByRole('button', { name: T.boton }))
    const campo = (await screen.findByDisplayValue(/unirse\/abc$/)) as HTMLInputElement
    const copiar = screen.getByRole('button', { name: T.copiar })
    copiar.focus()
    fireEvent.click(copiar)
    expect(await screen.findByText(INSTITUCION.noPudimosCopiar)).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(campo))
    expect(campo.selectionEnd! - campo.selectionStart!).toBe(campo.value.length)
    fireEvent.click(copiar)
    await waitFor(() => expect(screen.queryByText(INSTITUCION.noPudimosCopiar)).toBeNull())
  })

  it.each([500, 409])('si «Generar link» falla (%i), el foco vuelve al botón y no queda en body', async (status) => {
    let responder!: (r: Response) => void
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((r) => { responder = r })))
    render(<InvitarDocente />)
    const boton = screen.getByRole('button', { name: T.boton })
    fireEvent.click(boton)
    // El navegador suelta el foco de un botón deshabilitado; jsdom no.
    document.body.tabIndex = -1
    document.body.focus()
    responder(new Response('{}', { status }))
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })
})
