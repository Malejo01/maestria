// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import userEvent from '@testing-library/user-event'
import { Portada } from './portada'
import type { PortalDeInstituto } from '@/lib/portal-institucion'
import { PORTAL, REPASO } from '@/lib/textos'

const push = vi.fn()
const refresh = vi.fn()
const signIn = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh, replace: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ signIn: (...a: unknown[]) => signIn(...a), useSession: () => ({ data: null, status: 'unauthenticated' }) }))

const materia = (n: number) => ({ slug: `materia-${n}`, nombre: `Materia ${n}`, unidades: 5, temas: 32 })

function portal(cambios: Partial<PortalDeInstituto> = {}): PortalDeInstituto {
  return {
    id: 1,
    slug: 'instituto-demo',
    nombre: 'Instituto Demo',
    descripcion: 'Un instituto de ejemplo.',
    materias: 3,
    carreras: [
      {
        nombre: 'Profesorado de Matemática',
        anios: [
          { anio: 1, materias: [materia(1), materia(2)] },
          { anio: 2, materias: [materia(3)] },
        ],
      },
    ],
    ...cambios,
  }
}

const dos = (): PortalDeInstituto =>
  portal({
    carreras: [
      { nombre: 'Carrera A', anios: [{ anio: 1, materias: [materia(1)] }] },
      { nombre: 'Carrera B', anios: [{ anio: 1, materias: [{ slug: 'algebra', nombre: 'Álgebra', unidades: 2, temas: 7 }] }] },
    ],
    materias: 2,
  })

const llamadas: { url: string; cuerpo: unknown }[] = []
let respuestas: Record<string, { status: number; cuerpo: unknown }>

beforeEach(() => {
  llamadas.length = 0
  push.mockClear()
  refresh.mockClear()
  signIn.mockClear()
  respuestas = {
    entrar: { status: 200, cuerpo: { ok: true } },
    materias: { status: 200, cuerpo: { id: 77, creada: true } },
    salir: { status: 200, cuerpo: { ok: true } },
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      llamadas.push({ url, cuerpo: init?.body ? JSON.parse(String(init.body)) : null })
      const r = respuestas[url.split('/').pop() as string]
      return new Response(JSON.stringify(r.cuerpo), { status: r.status })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Portada · lo que se ve', () => {
  it('un h1 con el nombre, la descripción del instituto (la escribe el admin) y «No hace falta cuenta»', () => {
    render(<Portada portal={portal()} quien={null} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Instituto Demo')
    expect(screen.getByText('Un instituto de ejemplo.')).toBeTruthy()
    expect(screen.getByText(PORTAL.portada.sinCuenta)).toBeTruthy()
  })

  it('con una sola carrera arranca abierta, con años y la nota de cada materia', () => {
    render(<Portada portal={portal()} quien={null} />)
    const boton = screen.getByRole('button', { name: /Profesorado de Matemática/ })
    expect(boton.getAttribute('aria-expanded')).toBe('true')
    expect(boton.textContent).toContain('3 materias')
    expect(screen.getByRole('heading', { level: 3, name: '1.º año' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Materia 1/ }).textContent).toContain('5 unidades · 32 temas')
  })

  it('con varias carreras arrancan cerradas y el botón las abre y las cierra', async () => {
    render(<Portada portal={dos()} quien={null} />)
    const a = screen.getByRole('button', { name: /Carrera A/ })
    expect(a.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('button', { name: /Materia 1/ })).toBeNull()
    await userEvent.click(a)
    expect(a.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('button', { name: /Materia 1/ })).toBeTruthy()
    await userEvent.click(a)
    expect(screen.queryByRole('button', { name: /Materia 1/ })).toBeNull()
  })

  it('sin materias: el aviso de «Todavía no hay materias cargadas»', () => {
    render(<Portada portal={portal({ carreras: [], materias: 0 })} quien={null} />)
    expect(screen.getByText(PORTAL.portada.vacio)).toBeTruthy()
  })
})

describe('Portada · el buscador', () => {
  const muchas = () =>
    portal({
      carreras: [
        { nombre: 'Carrera A', anios: [{ anio: 1, materias: Array.from({ length: 6 }, (_, i) => materia(i + 1)) }] },
        { nombre: 'Carrera B', anios: [{ anio: 1, materias: [{ slug: 'geometria', nombre: 'Geometría', unidades: 3, temas: 9 }, materia(7), materia(8)] }] },
      ],
      materias: 9,
    })

  it('no aparece con 8 materias o menos', () => {
    render(<Portada portal={portal({ materias: 8 })} quien={null} />)
    expect(screen.queryByRole('searchbox')).toBeNull()
  })

  it('con más de 8 filtra sin tildes, abre las carreras con coincidencias y avisa si no hay', async () => {
    render(<Portada portal={muchas()} quien={null} />)
    const campo = screen.getByRole('searchbox', { name: PORTAL.buscador.etiqueta })
    expect(campo.getAttribute('placeholder')).toBe('Ej.: álgebra')
    await userEvent.type(campo, 'geometria')
    expect(screen.getByRole('button', { name: /Geometría/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Carrera A/ })).toBeNull()
    await userEvent.clear(campo)
    await userEvent.type(campo, 'zzz')
    expect(screen.getByText(PORTAL.buscador.sinResultado('zzz'))).toBeTruthy()
  })
})

describe('Portada · entrar sin cuenta', () => {
  it('sin nadie: tocar una materia abre «¿Cómo te llamás?» con el botón de esa materia', async () => {
    render(<Portada portal={portal()} quien={null} />)
    await userEvent.click(screen.getByRole('button', { name: /Materia 2/ }))
    const dialogo = await screen.findByRole('dialog', { name: PORTAL.entrar.titulo })
    expect(within(dialogo).getByRole('button', { name: PORTAL.entrar.boton('Materia 2') })).toBeTruthy()
    expect(within(dialogo).getByText(PORTAL.entrar.otroCelular)).toBeTruthy()
    expect(llamadas).toHaveLength(0)
  })

  it('nombre vacío: avisa y no llama a nadie', async () => {
    render(<Portada portal={portal()} quien={null} />)
    await userEvent.click(screen.getByRole('button', { name: /Materia 1/ }))
    await userEvent.click(await screen.findByRole('button', { name: PORTAL.entrar.boton('Materia 1') }))
    expect(await screen.findByText(PORTAL.errores.nombreVacio)).toBeTruthy()
    expect(llamadas).toHaveLength(0)
  })

  it('con el nombre: entra, arma la materia y va a /autodidacta/<id>', async () => {
    render(<Portada portal={portal()} quien={null} />)
    await userEvent.click(screen.getByRole('button', { name: /Materia 3/ }))
    await userEvent.type(await screen.findByLabelText(PORTAL.entrar.campo), 'Ana')
    await userEvent.click(screen.getByRole('button', { name: PORTAL.entrar.boton('Materia 3') }))
    await waitFor(() => expect(push).toHaveBeenCalledWith('/autodidacta/77'))
    expect(llamadas).toEqual([
      { url: '/api/i/instituto-demo/entrar', cuerpo: { nombre: 'Ana' } },
      { url: '/api/i/instituto-demo/materias', cuerpo: { programa: 'materia-3' } },
    ])
  })

  it('el tope por IP y la falla de red tienen su texto', async () => {
    render(<Portada portal={portal()} quien={null} />)
    await userEvent.click(screen.getByRole('button', { name: /Materia 1/ }))
    await userEvent.type(await screen.findByLabelText(PORTAL.entrar.campo), 'Ana')
    respuestas.entrar = { status: 429, cuerpo: { error: 'x' } }
    await userEvent.click(screen.getByRole('button', { name: PORTAL.entrar.boton('Materia 1') }))
    expect(await screen.findByText(PORTAL.errores.tope)).toBeTruthy()
    respuestas.entrar = { status: 500, cuerpo: { error: 'x' } }
    await userEvent.click(screen.getByRole('button', { name: PORTAL.entrar.boton('Materia 1') }))
    expect(await screen.findByText(PORTAL.errores.red)).toBeTruthy()
    expect(push).not.toHaveBeenCalled()
  })

  it('«Ya tengo cuenta» sigue con Google y vuelve a la portada', async () => {
    render(<Portada portal={portal()} quien={null} />)
    await userEvent.click(screen.getByRole('button', { name: /Materia 1/ }))
    await userEvent.click(await screen.findByRole('button', { name: PORTAL.portada.yaTengoCuenta }))
    expect(signIn).toHaveBeenCalledWith('google', { callbackUrl: '/i/instituto-demo' })
  })
})

describe('Portada · quien ya entró', () => {
  it('muestra «Hola, Ana» y va directo a la materia, sin pedir el nombre', async () => {
    render(<Portada portal={portal()} quien={{ nombre: 'Ana Pérez', esInvitado: true }} />)
    expect(screen.getByText('Hola, Ana')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: /Materia 1/ }))
    await waitFor(() => expect(push).toHaveBeenCalledWith('/autodidacta/77'))
    await vaciarPromesas()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(llamadas.map((l) => l.url)).toEqual(['/api/i/instituto-demo/materias'])
  })

  it('«¿No sos vos? Empezar de nuevo» borra la cookie, vuelve a pedir el nombre y refresca', async () => {
    render(<Portada portal={portal()} quien={{ nombre: 'Ana Pérez', esInvitado: true }} />)
    await userEvent.click(screen.getByRole('button', { name: PORTAL.portada.noSoy }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(llamadas.map((l) => l.url)).toEqual(['/api/i/instituto-demo/salir'])
    await vaciarPromesas()
    expect(screen.queryByText('Hola, Ana')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /Materia 1/ }))
    expect(await screen.findByRole('dialog')).toBeTruthy()
  })

  it('una cuenta ve «Hola» pero no «Empezar de nuevo»', () => {
    render(<Portada portal={portal()} quien={{ nombre: 'Beto', esInvitado: false }} />)
    expect(screen.getByText('Hola, Beto')).toBeTruthy()
    expect(screen.queryByRole('button', { name: PORTAL.portada.noSoy })).toBeNull()
  })

  it('si no se pudo armar la materia, lo dice en la portada', async () => {
    respuestas.materias = { status: 404, cuerpo: { error: 'No encontramos esa materia.' } }
    render(<Portada portal={portal()} quien={{ nombre: 'Ana', esInvitado: true }} />)
    await userEvent.click(screen.getByRole('button', { name: /Materia 1/ }))
    expect((await screen.findByRole('alert')).textContent).toBe('No encontramos esa materia.')
    expect(push).not.toHaveBeenCalled()
  })
})

describe('Portada · ajustes de la revisión', () => {
  it('la carrera abierta se recuerda por nombre: buscar, tocar y borrar la búsqueda no abre otra', async () => {
    const muchas = portal({
      carreras: [
        { nombre: 'Carrera A', anios: [{ anio: 1, materias: Array.from({ length: 6 }, (_, i) => materia(i + 1)) }] },
        { nombre: 'Carrera B', anios: [{ anio: 1, materias: [{ slug: 'geometria', nombre: 'Geometría', unidades: 3, temas: 9 }, materia(7), materia(8)] }] },
      ],
      materias: 9,
    })
    render(<Portada portal={muchas} quien={null} />)
    const campo = screen.getByRole('searchbox')
    await userEvent.type(campo, 'geometria')
    await userEvent.click(screen.getByRole('button', { name: /Carrera B/ }))
    await userEvent.clear(campo)
    expect(screen.getByRole('button', { name: /Carrera A/ }).getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByRole('button', { name: /Carrera B/ }).getAttribute('aria-expanded')).toBe('false')
    await userEvent.click(screen.getByRole('button', { name: /Carrera B/ }))
    expect(screen.getByRole('button', { name: /Carrera A/ }).getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByRole('button', { name: /Carrera B/ }).getAttribute('aria-expanded')).toBe('true')
  })

  it('si /materias falla después de /entrar, ya figura «Hola» y el reintento no pide el nombre', async () => {
    respuestas.materias = { status: 500, cuerpo: { error: 'No pudimos armar tu materia. Probá de nuevo en un rato.' } }
    render(<Portada portal={portal()} quien={null} />)
    await userEvent.click(screen.getByRole('button', { name: /Materia 1/ }))
    await userEvent.type(await screen.findByLabelText(PORTAL.entrar.campo), 'Ana')
    await userEvent.click(screen.getByRole('button', { name: PORTAL.entrar.boton('Materia 1') }))
    expect(await screen.findByText('No pudimos armar tu materia. Probá de nuevo en un rato.')).toBeTruthy()
    expect(screen.getByText('Hola, Ana')).toBeTruthy()
    expect(push).not.toHaveBeenCalled()
  })
})

describe('BY5 · «Seguí con…»', () => {
  it('con materias empezadas se ve la sección con sus links', () => {
    render(<Portada portal={portal()} quien={{ nombre: 'Ana', esInvitado: true }} empezadas={[{ id: 12, nombre: 'Álgebra I', unidades: 3, temas: 11 }]} />)
    expect(screen.getByRole('heading', { name: PORTAL.portada.seguiCon })).toBeTruthy()
    const link = screen.getByRole('link', { name: /Álgebra I/ })
    expect(link.getAttribute('href')).toBe('/autodidacta/12')
    expect(link.className).toContain('min-h-11')
    expect(link.textContent).toContain(PORTAL.portada.seguir)
    expect(link.textContent).toContain('3 unidades · 11 temas')
  })
  it('sin conteo no pinta la nota', () => {
    render(<Portada portal={portal()} quien={{ nombre: 'Ana', esInvitado: true }} empezadas={[{ id: 12, nombre: 'Álgebra I' }]} />)
    expect(screen.getByRole('link', { name: /Álgebra I/ }).textContent).not.toContain('unidades')
  })
  it('sin materias, no se ve', () => {
    render(<Portada portal={portal()} quien={{ nombre: 'Ana', esInvitado: true }} empezadas={[]} />)
    expect(screen.queryByText(PORTAL.portada.seguiCon)).toBeNull()
    cleanup()
    render(<Portada portal={portal()} quien={null} />)
    expect(screen.queryByText(PORTAL.portada.seguiCon)).toBeNull()
  })
  it('CW4: con n = 1 y n = 3 dice cuántas hay para repasar, con el texto de REPASO.aviso', () => {
    const ana = { nombre: 'Ana', esInvitado: true }
    const { rerender } = render(<Portada portal={portal()} quien={ana} empezadas={[{ id: 12, nombre: 'Álgebra I' }]} repasar={{ 'Álgebra I': 1 }} />)
    expect(screen.getByRole('link', { name: /Álgebra I/ }).textContent).toContain(REPASO.aviso(1))
    rerender(<Portada portal={portal()} quien={ana} empezadas={[{ id: 12, nombre: 'Álgebra I' }]} repasar={{ 'Álgebra I': 3 }} />)
    expect(screen.getByRole('link', { name: /Álgebra I/ }).textContent).toContain(REPASO.aviso(3))
  })
  it('CW4: con 0 o sin dato no dice nada, y el enlace no lleva clases ring-', () => {
    render(<Portada portal={portal()} quien={{ nombre: 'Ana', esInvitado: true }} empezadas={[{ id: 12, nombre: 'Álgebra I' }]} repasar={{ 'Álgebra I': 0 }} />)
    const link = screen.getByRole('link', { name: /Álgebra I/ })
    expect(link.textContent).not.toContain('para repasar')
    expect(link.className).not.toMatch(/ring-/)
    expect(link.getAttribute('href')).toBe('/autodidacta/12')
  })
})
