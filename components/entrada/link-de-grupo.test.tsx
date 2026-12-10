// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { LinkDeGrupo } from './link-de-grupo'
import type { ResultadoVistaDelGrupo } from '@/lib/vista-del-grupo-server'

const inicial = {
  ok: true,
  vista: { classroom: { id: 1, name: '4.º A', subject_name: 'Matemática', nivel: null, grado: null, teacher_name: 'Profe' }, viewer: null, pendientes: [] },
} as unknown as ResultadoVistaDelGrupo

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh: vi.fn(), replace: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }), signIn: vi.fn() }))

const cuerpos: unknown[] = []
beforeEach(() => {
  cuerpos.length = 0
  push.mockClear()
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      cuerpos.push(JSON.parse(String(init.body)))
      return new Response('{}', { status: 200 })
    }
    return new Response(
      JSON.stringify({ classroom: { id: 1, name: '4.º A', subject_name: 'Matemática', nivel: null, grado: null, teacher_name: 'Profe' }, viewer: null, pendientes: [] }),
      { status: 200 },
    )
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('LinkDeGrupo · el botón de entrar (AZ7)', () => {
  it('«Entrar al grupo» no queda apagado por un campo vacío: avisa «Escribí tu nombre»', async () => {
    render(<LinkDeGrupo codigo="ABC234" />)
    const boton = await screen.findByRole('button', { name: 'Entrar al grupo' })
    expect((boton as HTMLButtonElement).disabled).toBe(false)
    await userEvent.click(boton)
    expect(await screen.findByText('Escribí tu nombre.')).toBeTruthy()
    expect(cuerpos).toHaveLength(0)
  })

  it('usa el valor del campo aunque el estado no se haya enterado (escribió antes de hidratar)', async () => {
    render(<LinkDeGrupo codigo="ABC234" />)
    const campo = (await screen.findByLabelText('¿Cómo te llamás?')) as HTMLInputElement
    // Se cambia el valor del DOM sin disparar el evento de cambio: es lo que pasa antes de la hidratación.
    campo.value = 'Valen Pérez'
    fireEvent.submit(campo.closest('form') as HTMLFormElement)
    await waitFor(() => expect(cuerpos).toHaveLength(1))
    expect(cuerpos[0]).toMatchObject({ displayName: 'Valen Pérez' })
  })

  it('en el HTML del servidor el botón va apagado (antes de hidratar); ya hidratado, habilitado con el estado vacío', async () => {
    const html = renderToString(<LinkDeGrupo codigo="ABC234" inicial={inicial} />)
    expect(html).toMatch(/<button[^>]*disabled[^>]*>[^<]*(?:<!-- -->)?Entrar al grupo/)
    expect(html).toContain('method="post"')
    render(<LinkDeGrupo codigo="ABC234" inicial={inicial} />)
    expect((screen.getByRole('button', { name: 'Entrar al grupo' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('el botón del HTML del servidor se dibuja igual que habilitado (sin la opacidad del apagado, que no llega a AA)', () => {
    const html = renderToString(<LinkDeGrupo codigo="ABC234" inicial={inicial} />)
    const boton = html.match(/<button[^>]*disabled[^>]*>(?=[^<]*(?:<!-- -->)?Entrar al grupo)/)?.[0] ?? ''
    expect(boton).toContain('disabled:opacity-100')
  })

  it('al entrar (ya hidratado) el botón sí se apaga mientras se entra, con el estilo de siempre', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    render(<LinkDeGrupo codigo="ABC234" inicial={inicial} />)
    const campo = screen.getByLabelText('¿Cómo te llamás?')
    await userEvent.type(campo, 'Valen')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar al grupo' }))
    const boton = await screen.findByRole('button', { name: /Entrando/ })
    expect((boton as HTMLButtonElement).disabled).toBe(true)
    expect(boton.className).not.toContain('disabled:opacity-100')
  })

  it('con el nombre vacío el foco va al campo', async () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={inicial} />)
    await userEvent.click(screen.getByRole('button', { name: 'Entrar al grupo' }))
    expect(document.activeElement).toBe(screen.getByLabelText('¿Cómo te llamás?'))
  })

  it('dos envíos seguidos hacen un solo join', async () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={inicial} />)
    const campo = screen.getByLabelText('¿Cómo te llamás?') as HTMLInputElement
    campo.value = 'Valen'
    const form = campo.closest('form') as HTMLFormElement
    fireEvent.submit(form)
    fireEvent.submit(form)
    await waitFor(() => expect(cuerpos).toHaveLength(1))
    expect(cuerpos).toHaveLength(1)
  })
})

describe('LinkDeGrupo · un código que no sirve no es un callejón (LS35)', () => {
  const noEncontrado = { ok: false, status: 404, error: 'No encontramos ningún grupo con ese código.' } as ResultadoVistaDelGrupo

  it('dice qué revisar, deja escribir otro código y mantiene «Volver al inicio»', async () => {
    render(<LinkDeGrupo codigo="ZZZ999" inicial={noEncontrado} />)
    expect(screen.getByRole('alert').textContent).toContain('No encontramos ningún grupo con ese código.')
    expect(screen.getByText(/Fijate que el código esté bien escrito/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Volver al inicio' })).toBeTruthy()

    const campo = screen.getByLabelText('Tu profe te pasó un código') as HTMLInputElement
    await userEvent.type(campo, 'abc-234')
    expect(campo.value).toBe('ABC234')
    await userEvent.click(screen.getByRole('button', { name: 'Ir al grupo' }))
    expect(push).toHaveBeenCalledWith('/aula/ABC234')
  })

  it('un código incompleto no navega y el aviso queda asociado al campo', async () => {
    render(<LinkDeGrupo codigo="ZZZ999" inicial={noEncontrado} />)
    const campo = screen.getByLabelText('Tu profe te pasó un código')
    await userEvent.type(campo, 'AB')
    await userEvent.click(screen.getByRole('button', { name: 'Ir al grupo' }))
    expect(push).not.toHaveBeenCalled()
    const aviso = document.getElementById(campo.getAttribute('aria-describedby') ?? '')
    expect(aviso?.textContent).toContain('6 caracteres')
  })

  it('un código de largo incorrecto en el link también ofrece el campo y la pista', () => {
    render(<LinkDeGrupo codigo="AB" />)
    expect(screen.getByLabelText('Tu profe te pasó un código')).toBeTruthy()
    expect(screen.getByText(/Fijate que el código esté bien escrito/)).toBeTruthy()
  })

  it('con un grupo cerrado (otro error) ofrece el campo pero no la pista de «mal escrito»', () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={{ ok: false, status: 403, error: 'Ese grupo está cerrado por el docente.' } as ResultadoVistaDelGrupo} />)
    expect(screen.getByLabelText('Tu profe te pasó un código')).toBeTruthy()
    expect(screen.queryByText(/Fijate que el código esté bien escrito/)).toBeNull()
  })
})

describe('LinkDeGrupo · LS33 · aviso legal', () => {
  it('el aviso deja 16 px (mt-4) para que su zona táctil de 44 px no tape el botón de arriba', async () => {
    render(<LinkDeGrupo codigo="ABC234" />)
    await screen.findByRole('button', { name: 'Entrar al grupo' })
    expect(document.querySelector('[data-aviso-legal]')!.className).toContain('mt-4')
  })

  it('LS35b · la pista sale del status 404, no del texto del error', () => {
    render(<LinkDeGrupo codigo="ZZZ999" inicial={{ ok: false, status: 404, error: 'Otra redacción cualquiera.' } as ResultadoVistaDelGrupo} />)
    expect(screen.getByText(/Fijate que el código esté bien escrito/)).toBeTruthy()
  })

  it('LS35b · con un 500 del servidor no hay pista, aunque el texto se parezca', () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={{ ok: false, status: 500, error: 'No encontramos ningún grupo con ese código.' } as ResultadoVistaDelGrupo} />)
    expect(screen.queryByText(/Fijate que el código esté bien escrito/)).toBeNull()
  })

  it('LS35b · sin dato del servidor, el pedido del navegador decide por el status: 404 con pista, 403 sin pista', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Texto propio del 404' }), { status: 404 })))
    const primero = render(<LinkDeGrupo codigo="ABC234" />)
    expect(await screen.findByText(/Fijate que el código esté bien escrito/)).toBeTruthy()
    primero.unmount()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Ese grupo está cerrado por el docente.' }), { status: 403 })))
    render(<LinkDeGrupo codigo="ABC234" />)
    expect(await screen.findByText('Ese grupo está cerrado por el docente.')).toBeTruthy()
    expect(screen.queryByText(/Fijate que el código esté bien escrito/)).toBeNull()
  })
})

describe('LinkDeGrupo · LS90 · un solo h1 en cada estado', () => {
  const h1 = () => screen.getAllByRole('heading', { level: 1 })

  it('grupo no encontrado: el mensaje visible es el h1 y sigue avisando como alerta', () => {
    render(<LinkDeGrupo codigo="ZZZ999" inicial={{ ok: false, status: 404, error: 'No encontramos ningún grupo con ese código.' } as ResultadoVistaDelGrupo} />)
    expect(h1()).toHaveLength(1)
    expect(h1()[0].textContent).toBe('No encontramos ningún grupo con ese código.')
    expect(screen.getByRole('alert').textContent).toContain('No encontramos ningún grupo con ese código.')
  })

  it('grupo cerrado (otro error): también un solo h1', () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={{ ok: false, status: 403, error: 'Ese grupo está cerrado por el docente.' } as ResultadoVistaDelGrupo} />)
    expect(h1()).toHaveLength(1)
    expect(h1()[0].textContent).toBe('Ese grupo está cerrado por el docente.')
  })

  it('vista previa para unirse: el h1 es la materia, uno solo', () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={inicial} />)
    expect(h1()).toHaveLength(1)
    expect(h1()[0].textContent).toBe('Matemática')
  })

  it('vista previa con «¿Sos alguno de estos?»: sigue habiendo un solo h1 (lo otro es h2)', () => {
    const conPendientes = {
      ok: true,
      vista: { classroom: { id: 1, name: '4.º A', subject_name: 'Matemática', nivel: null, grado: null, teacher_name: 'Profe' }, viewer: null, pendientes: [{ id: 'p1', nombre: 'Ana' }] },
    } as unknown as ResultadoVistaDelGrupo
    render(<LinkDeGrupo codigo="ABC234" inicial={conPendientes} />)
    expect(h1()).toHaveLength(1)
    expect(h1()[0].textContent).toBe('Matemática')
  })
})
