// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import userEvent from '@testing-library/user-event'
import { Portada } from './portada'
import type { PortalDeInstituto } from '@/lib/portal-institucion'
import { PEDIDO_LISTO, PORTAL, REPASO } from '@/lib/textos'
import { claveDelBorrador } from '@/lib/borrador-tp'

const push = vi.fn()
const refresh = vi.fn()
const signIn = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh, replace: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ signIn: (...a: unknown[]) => signIn(...a), getProviders: async () => ({ google: {} }), useSession: () => ({ data: null, status: 'unauthenticated' }) }))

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
      { nombre: 'Carrera A', anios: [{ anio: 1, materias: [materia(1)] }, { anio: 2, materias: [materia(3)] }] },
      { nombre: 'Carrera B', anios: [{ anio: 1, materias: [{ slug: 'algebra', nombre: 'Álgebra', unidades: 2, temas: 7 }] }] },
    ],
    materias: 2,
  })

/** BW1: la portada es paso a paso; esto toca el botón de un año (y la carrera, si se la pide). */
const alAnio = async (anio: string, carrera?: string) => {
  if (carrera) await userEvent.click(screen.getByRole('button', { name: new RegExp(carrera) }))
  await userEvent.click(screen.getByRole('button', { name: anio }))
}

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

  it('con una sola carrera va directo al año: botones grandes y, al elegir uno, sus materias con la nota', async () => {
    render(<Portada portal={portal()} quien={null} />)
    expect(screen.getByRole('heading', { level: 2, name: PORTAL.pasos.anio })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Profesorado/ })).toBeNull()
    expect(screen.getByRole('button', { name: '2.º año' })).toBeTruthy()
    await alAnio('1.er año')
    expect(screen.getByRole('button', { name: /Materia 1/ }).textContent).toContain('5 unidades · 32 temas')
    expect(screen.queryByRole('button', { name: /Materia 3/ })).toBeNull()
  })

  it('con varias carreras pide primero la carrera, después el año y «Volver» retrocede de a un paso', async () => {
    render(<Portada portal={dos()} quien={null} />)
    expect(screen.getByRole('heading', { level: 2, name: PORTAL.pasos.carrera })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: /Carrera A/ }))
    await userEvent.click(screen.getByRole('button', { name: '1.er año' }))
    expect(screen.getByRole('button', { name: /Materia 1/ })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: /^Volver/ }))
    expect(screen.getByRole('heading', { name: PORTAL.pasos.anio })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: /^Volver/ }))
    expect(screen.getByRole('heading', { name: PORTAL.pasos.carrera })).toBeTruthy()
  })

  it('el paso queda en la URL, «atrás» vuelve al paso anterior y viene de la URL al cargar', async () => {
    window.history.replaceState(null, '', '/i/instituto-demo')
    const { unmount } = render(<Portada portal={portal()} quien={null} />)
    await alAnio('2.º año')
    expect(window.location.search).toBe('?anio=2')
    window.history.back()
    await screen.findByRole('heading', { name: PORTAL.pasos.anio })
    unmount()
    render(<Portada portal={portal()} quien={null} paso={{ carrera: null, anio: '2' }} />)
    expect(screen.getByRole('button', { name: /Materia 3/ })).toBeTruthy()
  })

  it('«¿Tu materia no está?» siempre a la vista, con un link que lleva el año y la carrera elegidos', async () => {
    render(<Portada portal={dos()} quien={null} />)
    const link = () => screen.getByRole('link', { name: PORTAL.pedirMateria }).getAttribute('href')
    expect(link()).toBe('/i/instituto-demo/pedir')
    await alAnio('1.er año', 'Carrera A')
    expect(link()).toBe('/i/instituto-demo/pedir?anio=1&carrera=Carrera+A')
  })

  it('con un solo año en la carrera salta a las materias, con «Carrera · año» y «Volver» a la carrera', async () => {
    render(<Portada portal={dos()} quien={null} />)
    await userEvent.click(screen.getByRole('button', { name: /Carrera B/ }))
    expect(screen.getByRole('heading', { name: PORTAL.pasos.dondeEstas('Carrera B', '1.er año') })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Álgebra/ })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: PORTAL.pasos.volverA('carrera') }))
    expect(screen.getByRole('heading', { name: PORTAL.pasos.carrera })).toBeTruthy()
  })

  it('un año sin materias (de la URL) lo dice y ofrece pedirla', () => {
    render(<Portada portal={portal()} quien={null} paso={{ carrera: null, anio: '5' }} />)
    expect(screen.getByText(PORTAL.pasos.anioVacio('5.º año'))).toBeTruthy()
    expect(screen.getByRole('link', { name: PORTAL.pasos.pedirAnioVacio }).getAttribute('href')).toBe('/i/instituto-demo/pedir?anio=5')
  })

  it('sin materias: el aviso de «Todavía no hay materias cargadas»', () => {
    render(<Portada portal={portal({ carreras: [], materias: 0 })} quien={null} />)
    expect(screen.getByText(PORTAL.portada.vacio)).toBeTruthy()
  })
})

describe('Portada · el buscador', () => {
  const geometria = { slug: 'geometria', nombre: 'Geometría', unidades: 3, temas: 9 }
  const muchas = (cuantas: number) =>
    portal({
      carreras: [{ nombre: 'Carrera A', anios: [{ anio: 1, materias: [geometria, ...Array.from({ length: cuantas - 1 }, (_, i) => materia(i + 1))] }] }],
      materias: cuantas,
    })

  it('no aparece con 8 materias en el año o menos', async () => {
    render(<Portada portal={muchas(8)} quien={null} />)
    expect(screen.queryByRole('searchbox')).toBeNull()
  })

  it('con más de 8 filtra sin tildes y avisa si no hay', async () => {
    render(<Portada portal={muchas(9)} quien={null} />)
    const campo = screen.getByRole('searchbox', { name: PORTAL.buscador.etiqueta })
    expect(campo.getAttribute('placeholder')).toBe('Ej.: álgebra')
    await userEvent.type(campo, 'geometria')
    expect(screen.getByRole('button', { name: /Geometría/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Materia 1/ })).toBeNull()
    await userEvent.clear(campo)
    await userEvent.type(campo, 'zzz')
    expect(screen.getByText(PORTAL.buscador.sinResultado('zzz'))).toBeTruthy()
  })
})

describe('Portada · entrar sin cuenta', () => {
  it('sin nadie: tocar una materia abre «¿Cómo te llamás?» con el botón de esa materia', async () => {
    render(<Portada portal={portal()} quien={null} />)
    await alAnio('1.er año')
    await userEvent.click(screen.getByRole('button', { name: /Materia 2/ }))
    const dialogo = await screen.findByRole('dialog', { name: PORTAL.entrar.titulo })
    expect(within(dialogo).getByRole('button', { name: PORTAL.entrar.boton('Materia 2') })).toBeTruthy()
    // ux66: lo de «otro celular» no va en el alta; lo dice la portada al volver.
    expect(dialogo.textContent).not.toMatch(/otro celular/i)
    expect(llamadas).toHaveLength(0)
  })

  it('nombre vacío: avisa y no llama a nadie', async () => {
    render(<Portada portal={portal()} quien={null} />)
    await alAnio('1.er año')
    await userEvent.click(screen.getByRole('button', { name: /Materia 1/ }))
    await userEvent.click(await screen.findByRole('button', { name: PORTAL.entrar.boton('Materia 1') }))
    expect(await screen.findByText(PORTAL.errores.nombreVacio)).toBeTruthy()
    expect(llamadas).toHaveLength(0)
  })

  it('con el nombre: entra, arma la materia y va a /autodidacta/<id>', async () => {
    render(<Portada portal={portal()} quien={null} />)
    await alAnio('2.º año')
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
    await alAnio('1.er año')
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
    await alAnio('1.er año')
    await userEvent.click(screen.getByRole('button', { name: /Materia 1/ }))
    await userEvent.click(await screen.findByRole('button', { name: PORTAL.portada.yaTengoCuenta }))
    // L19-b: antes de ir a Google se comprueba la conexión, y la vuelta lleva el paso en el que estaba.
    await waitFor(() => expect(signIn).toHaveBeenCalledWith('google', { callbackUrl: '/i/instituto-demo?anio=1' }))
  })
})

describe('Portada · quien ya entró', () => {
  it('muestra «Hola, Ana» y va directo a la materia, sin pedir el nombre', async () => {
    render(<Portada portal={portal()} quien={{ nombre: 'Ana Pérez', esInvitado: true }} />)
    expect(screen.getByText('Hola, Ana')).toBeTruthy()
    await alAnio('1.er año')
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
    await alAnio('1.er año')
    await userEvent.click(screen.getByRole('button', { name: /Materia 1/ }))
    expect(await screen.findByRole('dialog')).toBeTruthy()
  })

  it('DA2 · «No soy…» borra los borradores del TP de este navegador y no otras claves', async () => {
    const clave = claveDelBorrador(1, 'caso', ['a'])
    window.localStorage.setItem(clave, '{}')
    window.localStorage.setItem('maestria:otra', 'queda')
    render(<Portada portal={portal()} quien={{ nombre: 'Ana Pérez', esInvitado: true }} />)
    await userEvent.click(screen.getByRole('button', { name: PORTAL.portada.noSoy }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(window.localStorage.getItem(clave)).toBeNull()
    expect(window.localStorage.getItem('maestria:otra')).toBe('queda')
    window.localStorage.clear()
  })

  it('una cuenta ve «Hola» pero no «Empezar de nuevo»', () => {
    render(<Portada portal={portal()} quien={{ nombre: 'Beto', esInvitado: false }} />)
    expect(screen.getByText('Hola, Beto')).toBeTruthy()
    expect(screen.queryByRole('button', { name: PORTAL.portada.noSoy })).toBeNull()
  })

  it('si no se pudo armar la materia, lo dice en la portada', async () => {
    respuestas.materias = { status: 404, cuerpo: { error: 'No encontramos esa materia.' } }
    render(<Portada portal={portal()} quien={{ nombre: 'Ana', esInvitado: true }} />)
    await alAnio('1.er año')
    await userEvent.click(screen.getByRole('button', { name: /Materia 1/ }))
    expect((await screen.findByRole('alert')).textContent).toBe('No encontramos esa materia.')
    expect(push).not.toHaveBeenCalled()
  })
})

describe('Portada · ajustes de la revisión', () => {
  it('buscar y borrar la búsqueda no saca del año elegido', async () => {
    const muchas = portal({
      carreras: [{ nombre: 'Carrera A', anios: [{ anio: 1, materias: Array.from({ length: 9 }, (_, i) => materia(i + 1)) }] }],
      materias: 9,
    })
    render(<Portada portal={muchas} quien={null} />)
    const campo = screen.getByRole('searchbox')
    await userEvent.type(campo, 'zzz')
    await userEvent.clear(campo)
    expect(screen.getByRole('button', { name: /Materia 9/ })).toBeTruthy()
    expect(screen.getByRole('heading', { name: PORTAL.pasos.dondeEstas(null, '1.er año') })).toBeTruthy()
  })

  it('si /materias falla después de /entrar, ya figura «Hola» y el reintento no pide el nombre', async () => {
    respuestas.materias = { status: 500, cuerpo: { error: 'No pudimos armar tu materia. Probá de nuevo en un rato.' } }
    render(<Portada portal={portal()} quien={null} />)
    await alAnio('1.er año')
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

describe('DB1 · «Ya está la materia que pediste»', () => {
  const ana = { nombre: 'Ana', esInvitado: true }
  it('DC3.1: la tarjeta lleva el subtítulo de unidades y temas, y el tono de acento', () => {
    render(<Portada portal={portal()} quien={ana} pedidas={['materia-2']} />)
    const boton = screen.getByRole('button', { name: PEDIDO_LISTO.practicarMateria('Materia 2') })
    const tarjeta = boton.closest('li') as HTMLElement
    expect(within(tarjeta).getByText(PORTAL.portada.nota(5, 32))).toBeTruthy()
    expect(tarjeta.className).toContain('bg-accion-tenue')
    expect(tarjeta.className).toContain('border-accion-tenue-borde')
    expect(tarjeta.className, 'DD5: borde de acento reforzado, sin sombra').toContain('border-l-accion')
    expect(tarjeta.className).not.toMatch(/shadow/)
  })
  it('con un slug pedido que está en la portada se ve la línea con la materia y «Practicar»', () => {
    render(<Portada portal={portal()} quien={ana} pedidas={['materia-2']} />)
    expect(screen.getByRole('heading', { name: PEDIDO_LISTO.titulo })).toBeTruthy()
    const boton = screen.getByRole('button', { name: PEDIDO_LISTO.practicarMateria('Materia 2') })
    expect(boton.textContent).toBe(PEDIDO_LISTO.practicar)
    expect(boton.className).toContain('min-h-11')
  })
  it('«Practicar» sigue el mismo camino que tocar la tarjeta: arma la materia y va a ella', async () => {
    render(<Portada portal={portal()} quien={ana} pedidas={['materia-2']} />)
    await userEvent.click(screen.getByRole('button', { name: PEDIDO_LISTO.practicarMateria('Materia 2') }))
    await waitFor(() => expect(push).toHaveBeenCalledWith('/autodidacta/77'))
    expect(llamadas).toEqual([{ url: '/api/i/instituto-demo/materias', cuerpo: { programa: 'materia-2' } }])
  })
  it('sin nadie, «Practicar» pide el nombre como la tarjeta', async () => {
    render(<Portada portal={portal()} quien={null} pedidas={['materia-1']} />)
    await userEvent.click(screen.getByRole('button', { name: PEDIDO_LISTO.practicarMateria('Materia 1') }))
    expect(await screen.findByRole('dialog', { name: PORTAL.entrar.titulo })).toBeTruthy()
    expect(llamadas).toHaveLength(0)
  })
  it('con un slug que no está en la portada, o sin pedidas, no hay línea', () => {
    render(<Portada portal={portal()} quien={ana} pedidas={['otro-slug']} />)
    expect(screen.queryByText(PEDIDO_LISTO.titulo)).toBeNull()
    cleanup()
    render(<Portada portal={portal()} quien={ana} />)
    expect(screen.queryByText(PEDIDO_LISTO.titulo)).toBeNull()
    cleanup()
    render(<Portada portal={portal()} quien={ana} pedidas={[]} />)
    expect(screen.queryByText(PEDIDO_LISTO.titulo)).toBeNull()
  })
  it('muestra hasta 3, en el orden que llegan, y va arriba de «Seguí con…»', () => {
    render(<Portada portal={portal()} quien={ana} pedidas={['materia-3', 'materia-1', 'materia-2', 'materia-9']} empezadas={[{ id: 12, nombre: 'Álgebra I' }]} />)
    const botones = screen.getAllByRole('button', { name: /^Practicar / }).map((b) => b.getAttribute('aria-label') ?? b.textContent)
    expect(botones).toEqual([PEDIDO_LISTO.practicarMateria('Materia 3'), PEDIDO_LISTO.practicarMateria('Materia 1'), PEDIDO_LISTO.practicarMateria('Materia 2')])
    const titulo = screen.getByRole('heading', { name: PEDIDO_LISTO.titulo })
    const segui = screen.getByRole('heading', { name: PORTAL.portada.seguiCon })
    expect(titulo.compareDocumentPosition(segui) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('DC2 · el slot «traspaso»', () => {
  it('se dibuja después del h1 y de la descripción, y antes de las carreras', () => {
    render(<Portada portal={portal()} quien={null} traspaso={<p data-testid="pregunta">¿Es tuya?</p>} />)
    const h1 = screen.getByRole('heading', { level: 1 })
    const descripcion = screen.getByText('Un instituto de ejemplo.')
    const pregunta = screen.getByTestId('pregunta')
    expect(h1.compareDocumentPosition(pregunta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(descripcion.compareDocumentPosition(pregunta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const carreras = screen.getAllByRole('button')[0]
    expect(pregunta.compareDocumentPosition(carreras) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
