// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { LinkDeGrupo } from './link-de-grupo'
import type { ResultadoVistaDelGrupo } from '@/lib/vista-del-grupo-server'
import { ENTRADA, GRUPO, NOMBRE_REPETIDO } from '@/lib/textos'

const inicial = {
  ok: true,
  vista: { classroom: { id: 1, name: '4.º A', subject_name: 'Matemática', nivel: null, grado: null, teacher_name: 'Profe' }, viewer: null, pendientes: [] },
} as unknown as ResultadoVistaDelGrupo

const push = vi.fn()
const replace = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh: vi.fn(), replace }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }), signIn: vi.fn() }))

const cuerpos: unknown[] = []
beforeEach(() => {
  cuerpos.length = 0
  push.mockClear()
  replace.mockClear()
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
    const boton = await screen.findByRole('button', { name: GRUPO.entrar })
    expect((boton as HTMLButtonElement).disabled).toBe(false)
    await userEvent.click(boton)
    expect(await screen.findByText(GRUPO.nombre.vacio)).toBeTruthy()
    expect(cuerpos).toHaveLength(0)
  })

  it('usa el valor del campo aunque el estado no se haya enterado (escribió antes de hidratar)', async () => {
    render(<LinkDeGrupo codigo="ABC234" />)
    const campo = (await screen.findByLabelText(GRUPO.nombre.etiqueta)) as HTMLInputElement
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
    expect((screen.getByRole('button', { name: GRUPO.entrar }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('el botón del HTML del servidor se dibuja igual que habilitado (sin el estilo apagado, que no llega a AA)', () => {
    const html = renderToString(<LinkDeGrupo codigo="ABC234" inicial={inicial} />)
    const boton = html.match(/<button[^>]*disabled[^>]*>(?=[^<]*(?:<!-- -->)?Entrar al grupo)/)?.[0] ?? ''
    expect(boton).toContain('data-parece-habilitado')
  })

  it('al entrar (ya hidratado) el botón sí se apaga mientras se entra, con el estilo de siempre', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    render(<LinkDeGrupo codigo="ABC234" inicial={inicial} />)
    const campo = screen.getByLabelText(GRUPO.nombre.etiqueta)
    await userEvent.type(campo, 'Valen')
    await userEvent.click(screen.getByRole('button', { name: GRUPO.entrar }))
    const boton = await screen.findByRole('button', { name: /Entrando/ })
    expect((boton as HTMLButtonElement).disabled).toBe(true)
    expect(boton.hasAttribute('data-parece-habilitado')).toBe(false)
  })

  it('con el nombre vacío el foco va al campo', async () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={inicial} />)
    await userEvent.click(screen.getByRole('button', { name: GRUPO.entrar }))
    expect(document.activeElement).toBe(screen.getByLabelText(GRUPO.nombre.etiqueta))
  })

  it('dos envíos seguidos hacen un solo join', async () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={inicial} />)
    const campo = screen.getByLabelText(GRUPO.nombre.etiqueta) as HTMLInputElement
    campo.value = 'Valen'
    const form = campo.closest('form') as HTMLFormElement
    fireEvent.submit(form)
    fireEvent.submit(form)
    await waitFor(() => expect(cuerpos).toHaveLength(1))
    expect(cuerpos).toHaveLength(1)
  })
})

describe('LinkDeGrupo · un código que no sirve no es un callejón (LS35)', () => {
  const noEncontrado = { ok: false, status: 404, error: GRUPO.noEncontrado } as ResultadoVistaDelGrupo

  it('dice qué revisar, deja escribir otro código y mantiene «Volver al inicio»', async () => {
    render(<LinkDeGrupo codigo="ZZZ999" inicial={noEncontrado} />)
    expect(screen.getAllByRole('status').some((e) => e.querySelector('h1') && e.textContent?.includes(GRUPO.noEncontrado)), 'el h1 está dentro de un estado (cortés)').toBe(true)
    expect(screen.getByText(GRUPO.queRevisar)).toBeTruthy()
    expect(screen.getByRole('link', { name: GRUPO.volverAlInicio })).toBeTruthy()

    const campo = screen.getByLabelText(ENTRADA.codigo.etiqueta) as HTMLInputElement
    await userEvent.type(campo, 'abc-234')
    expect(campo.value).toBe('ABC234')
    await userEvent.click(screen.getByRole('button', { name: ENTRADA.codigo.irAccesible }))
    expect(push).toHaveBeenCalledWith('/aula/ABC234')
  })

  it('un código incompleto no navega y el aviso queda asociado al campo', async () => {
    render(<LinkDeGrupo codigo="ZZZ999" inicial={noEncontrado} />)
    const campo = screen.getByLabelText(ENTRADA.codigo.etiqueta)
    await userEvent.type(campo, 'AB')
    await userEvent.click(screen.getByRole('button', { name: ENTRADA.codigo.irAccesible }))
    expect(push).not.toHaveBeenCalled()
    const aviso = document.getElementById(campo.getAttribute('aria-describedby') ?? '')
    expect(aviso?.textContent).toContain(ENTRADA.codigo.incompleto(6))
  })

  it('un código de largo incorrecto en el link también ofrece el campo y la pista', () => {
    render(<LinkDeGrupo codigo="AB" />)
    expect(screen.getByLabelText(ENTRADA.codigo.etiqueta)).toBeTruthy()
    expect(screen.getByText(GRUPO.queRevisar)).toBeTruthy()
  })

  it('con un grupo cerrado (otro error) ofrece el campo pero no la pista de «mal escrito»', () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={{ ok: false, status: 403, error: 'Ese grupo está cerrado por el docente.' } as ResultadoVistaDelGrupo} />)
    expect(screen.getByLabelText(ENTRADA.codigo.etiqueta)).toBeTruthy()
    expect(screen.queryByText(GRUPO.queRevisar)).toBeNull()
  })
})

describe('LinkDeGrupo · LS33 · aviso legal', () => {
  it('el aviso deja 16 px (mt-4) para que su zona táctil de 44 px no tape el botón de arriba', async () => {
    render(<LinkDeGrupo codigo="ABC234" />)
    await screen.findByRole('button', { name: GRUPO.entrar })
    expect(document.querySelector('[data-aviso-legal]')!.className).toContain('mt-4')
  })

  it('LS35b · la pista sale del status 404, no del texto del error', () => {
    render(<LinkDeGrupo codigo="ZZZ999" inicial={{ ok: false, status: 404, error: 'Otra redacción cualquiera.' } as ResultadoVistaDelGrupo} />)
    expect(screen.getByText(GRUPO.queRevisar)).toBeTruthy()
  })

  it('LS35b · con un 500 del servidor no hay pista, aunque el texto se parezca', () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={{ ok: false, status: 500, error: GRUPO.noEncontrado } as ResultadoVistaDelGrupo} />)
    expect(screen.queryByText(GRUPO.queRevisar)).toBeNull()
  })

  it('LS35b · sin dato del servidor, el pedido del navegador decide por el status: 404 con pista, 403 sin pista', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Texto propio del 404' }), { status: 404 })))
    const primero = render(<LinkDeGrupo codigo="ABC234" />)
    expect(await screen.findByText(GRUPO.queRevisar)).toBeTruthy()
    primero.unmount()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Ese grupo está cerrado por el docente.' }), { status: 403 })))
    render(<LinkDeGrupo codigo="ABC234" />)
    expect(await screen.findByText('Ese grupo está cerrado por el docente.')).toBeTruthy()
    expect(screen.queryByText(GRUPO.queRevisar)).toBeNull()
  })
})

describe('LinkDeGrupo · LS90 · un solo h1 en cada estado', () => {
  const h1 = () => screen.getAllByRole('heading', { level: 1 })

  it('grupo no encontrado: el mensaje visible es el h1 y avisa como estado (cortés), sin ninguna alerta', () => {
    render(<LinkDeGrupo codigo="ZZZ999" inicial={{ ok: false, status: 404, error: GRUPO.noEncontrado } as ResultadoVistaDelGrupo} />)
    expect(h1()).toHaveLength(1)
    expect(h1()[0].textContent).toBe(GRUPO.noEncontrado)
    expect(screen.getAllByRole('status').some((e) => e.querySelector('h1') && e.textContent?.includes(GRUPO.noEncontrado)), 'el h1 está dentro de un estado (cortés)').toBe(true)
    expect(screen.queryAllByRole('alert')).toHaveLength(0)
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

describe('LinkDeGrupo · LS90b · nunca dos alertas a la vez', () => {
  it('un intento que falla y después un nombre vacío: queda solo el aviso del nombre', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') return new Response(JSON.stringify({ error: 'No pudimos sumarte ahora.' }), { status: 500 })
      return new Response('{}', { status: 200 })
    }))
    render(<LinkDeGrupo codigo="ABC234" inicial={inicial} />)
    const campo = (await screen.findByLabelText(GRUPO.nombre.etiqueta)) as HTMLInputElement
    await userEvent.type(campo, 'Valen')
    await userEvent.click(screen.getByRole('button', { name: GRUPO.entrar }))
    expect((await screen.findByRole('alert')).textContent).toContain('No pudimos sumarte ahora.')
    await userEvent.clear(campo)
    await userEvent.click(screen.getByRole('button', { name: GRUPO.entrar }))
    const alertas = screen.getAllByRole('alert')
    expect(alertas).toHaveLength(1)
    expect(alertas[0].textContent).toBe(GRUPO.nombre.vacio)
  })
})

describe('LinkDeGrupo · LS90c · la región viva existe antes del error', () => {
  const region = () => document.querySelector('[data-aviso-del-grupo]') as HTMLElement | null

  it('mientras busca el grupo, la región ya está montada y vacía', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    render(<LinkDeGrupo codigo="ABC234" />)
    expect(region(), 'la región cortés tiene que existir antes de que llegue el error').toBeTruthy()
    expect(region()!.getAttribute('role')).toBe('status')
    expect(region()!.textContent).toBe('')
  })

  it('si el pedido del navegador falla, el h1 entra EN la región que ya estaba (no la crea con el texto puesto)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Ese grupo está cerrado por el docente.' }), { status: 403 })))
    render(<LinkDeGrupo codigo="ABC234" />)
    const antes = region()
    expect(antes).toBeTruthy()
    const titulo = await screen.findByRole('heading', { level: 1 })
    expect(titulo.textContent).toBe('Ese grupo está cerrado por el docente.')
    expect(region(), 'es la misma región, no una nueva').toBe(antes)
    expect(region()!.contains(titulo)).toBe(true)
  })

  it('también con una caída de red (sin conexión)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('red') }))
    render(<LinkDeGrupo codigo="ABC234" />)
    const antes = region()
    const titulo = await screen.findByRole('heading', { level: 1 })
    expect(titulo.textContent).toBe(GRUPO.sinConexion)
    expect(region()).toBe(antes)
    expect(region()!.contains(titulo)).toBe(true)
  })

  it('con la vista previa la región sigue ahí, vacía (el h1 es la materia, fuera de ella)', () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={inicial} />)
    expect(region()).toBeTruthy()
    expect(region()!.textContent).toBe('')
    expect(region()!.querySelector('h1')).toBeNull()
  })

  it('un código mal escrito (sin pedido): el h1 está dentro de la región, y sigue sin haber alertas', () => {
    render(<LinkDeGrupo codigo="x" />)
    expect(region()!.querySelector('h1')?.textContent).toBe(GRUPO.codigoInvalido)
    expect(screen.queryAllByRole('alert')).toHaveLength(0)
  })
})

describe('LinkDeGrupo · LS377 · volver atrás después de entrar', () => {
  it('al entrar va a «Mis aulas» con `replace`: «atrás» no devuelve al botón de entrar del grupo', async () => {
    render(<LinkDeGrupo codigo="ABC234" />)
    const campo = (await screen.findByLabelText(GRUPO.nombre.etiqueta)) as HTMLInputElement
    await userEvent.type(campo, 'Valen Pérez')
    await userEvent.click(screen.getByRole('button', { name: GRUPO.entrar }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/aulas'))
    expect(push).not.toHaveBeenCalledWith('/aulas')
  })
})

describe('EQB28.3 · el alumno de un curso lee «curso» en el botón', () => {
  const de = (modalidad: 'curso' | 'particular' | null, viewer: unknown = null) =>
    ({ ok: true, vista: { classroom: { id: 1, name: '4.º A', subject_name: 'Matemática', nivel: null, grado: null, teacher_name: 'Profe', modalidad }, viewer, pendientes: [] } }) as unknown as ResultadoVistaDelGrupo

  it('curso: «Entrar al curso», con y sin identidad; la frase legal no cambia', () => {
    const { container, unmount } = render(<LinkDeGrupo codigo="ABC234" inicial={de('curso')} />)
    expect(screen.getByRole('button', { name: 'Entrar al curso' })).toBeTruthy()
    expect(container.querySelector('[data-aviso-legal]')?.textContent).toContain('entrar al grupo')
    unmount()
    render(<LinkDeGrupo codigo="ABC234" inicial={de('curso', { displayName: 'Ana', isGuest: true })} />)
    expect(screen.getByRole('button', { name: 'Entrar al curso como Ana' })).toBeTruthy()
  })

  it('sin modalidad: «Entrar al grupo», como siempre', () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={de(null)} />)
    expect(screen.getByRole('button', { name: GRUPO.entrar })).toBeTruthy()
  })

  it('EQG7 · particular: «Entrar», con y sin identidad, sin hablar de un grupo', () => {
    const { unmount } = render(<LinkDeGrupo codigo="ABC234" inicial={de('particular')} />)
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeTruthy()
    unmount()
    render(<LinkDeGrupo codigo="ABC234" inicial={de('particular', { displayName: 'Ana', isGuest: true })} />)
    expect(screen.getByRole('button', { name: 'Entrar como Ana' })).toBeTruthy()
  })
})

describe('LinkDeGrupo · EQB29.1 · el rechazo va junto al botón de entrar', () => {
  it('queda entre el campo y el botón, como alerta, antes de «Ya tengo cuenta» y del aviso legal', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Este curso todavía no recibe alumnos por link.' }), { status: 402 })))
    render(<LinkDeGrupo codigo="ABC234" inicial={inicial} />)
    const campo = screen.getByLabelText(GRUPO.nombre.etiqueta)
    await userEvent.type(campo, 'Valen')
    const boton = screen.getByRole('button', { name: GRUPO.entrar })
    await userEvent.click(boton)
    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toBe('Este curso todavía no recibe alumnos por link.')
    expect(campo.compareDocumentPosition(alerta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(alerta.compareDocumentPosition(boton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getAllByRole('alert')).toHaveLength(1)
  })
})

describe('EQB31.1 · en un curso, el resto de la pantalla también dice «curso»', () => {
  const deCurso = (modalidad: 'curso' | null) =>
    ({ ok: true, vista: { classroom: { id: 1, name: '4.º A', subject_name: 'Matemática', nivel: null, grado: null, teacher_name: 'Profe', modalidad }, viewer: null, pendientes: [] } }) as unknown as ResultadoVistaDelGrupo
  const entrar = (respuesta: () => Promise<Response>, boton: string) => {
    vi.stubGlobal('fetch', vi.fn(respuesta))
    fireEvent.change(screen.getByLabelText(GRUPO.nombre.etiqueta), { target: { value: 'Grupo Prueba' } })
    fireEvent.click(screen.getByRole('button', { name: boton }))
  }

  it.each([
    ['curso' as const, 'Entrar al curso', 'No pudimos sumarte al curso. Probá de nuevo.'],
    [null, GRUPO.entrar, GRUPO.noPudimosSumarte],
  ])('%s: el error al entrar', async (modalidad, boton, texto) => {
    render(<LinkDeGrupo codigo="ABC234" inicial={deCurso(modalidad)} />)
    entrar(async () => new Response('{}', { status: 500 }), boton)
    expect((await screen.findByRole('alert')).textContent).toBe(texto)
  })

  it('el nombre repetido: título y detalle dicen «curso», y el nombre no se toca', async () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={deCurso('curso')} />)
    entrar(async () => new Response(JSON.stringify({ nombreRepetido: true }), { status: 409 }), 'Entrar al curso')
    expect(await screen.findByRole('heading', { name: '¿Ya entraste antes a este curso?' })).toBeTruthy()
    expect(screen.getByText('Ya hay alguien que se llama Grupo Prueba en este curso.')).toBeTruthy()
  })
})

describe('LinkDeGrupo · EQC6.5 · sin sessionStorage', () => {
  it('si leerlo falla, la pantalla se dibuja igual', async () => {
    const leer = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    render(<LinkDeGrupo codigo="ABC234" inicial={inicial} />)
    expect(await screen.findByLabelText(GRUPO.nombre.etiqueta)).toBeTruthy()
    leer.mockRestore()
  })
})

describe('LinkDeGrupo · EQF5', () => {
  const conVista = (extra: object, modalidad: string | null = null) => {
    const base = (inicial as Extract<ResultadoVistaDelGrupo, { ok: true }>).vista
    return { ok: true, vista: { ...base, classroom: { ...base.classroom, id: 12, modalidad }, ...extra } } as ResultadoVistaDelGrupo
  }

  it('la docente del grupo lee que es su link y va al grupo: ni «Te invitó» ni «Entrar»', () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={conVista({ esSuyo: true })} />)
    expect(screen.getByText(GRUPO.esTuyo.aviso)).toBeTruthy()
    expect(screen.getByRole('link', { name: GRUPO.esTuyo.boton }).getAttribute('href')).toBe('/teacher/grupos/12')
    expect(screen.queryByText(GRUPO.teInvito('Profe'))).toBeNull()
    expect(screen.queryByRole('button', { name: /^Entrar/ })).toBeNull()
  })

  it('en un curso dice «curso»', () => {
    render(<LinkDeGrupo codigo="ABC234" inicial={conVista({ esSuyo: true }, 'curso')} />)
    expect(screen.getByRole('link', { name: 'Ir al curso' })).toBeTruthy()
  })

  it('un grupo cerrado dice qué hacer; a quien era parte, dónde están sus tareas', () => {
    const cerrado = { ok: false, status: 403, error: 'Ese grupo está cerrado por el docente.' } as ResultadoVistaDelGrupo
    render(<LinkDeGrupo codigo="ABC234" inicial={cerrado} />)
    expect(screen.getByText(GRUPO.cerradoQueHacer)).toBeTruthy()
    cleanup()
    render(<LinkDeGrupo codigo="ABC234" inicial={{ ...cerrado, eraParte: true } as ResultadoVistaDelGrupo} />)
    expect(screen.queryByText(GRUPO.cerradoQueHacer)).toBeNull()
    expect(screen.getByText(GRUPO.cerradoEraParte)).toBeTruthy()
  })
})

describe('LinkDeGrupo · EQF7 · «Soy yo» desde otro navegador', () => {
  it('dice cómo seguir solo y copia el mensaje para su profe; si no se puede copiar, lo dice', async () => {
    const usuario = userEvent.setup()
    const copiar = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('no'))
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ nombreRepetido: true }), { status: 409 })))
    render(<LinkDeGrupo codigo="ABC234" inicial={inicial} />)
    await usuario.type(screen.getByRole('textbox'), 'Ana Paz')
    await usuario.click(screen.getByRole('button', { name: GRUPO.entrar }))
    await usuario.click(await screen.findByRole('button', { name: NOMBRE_REPETIDO.alumno.soyYo }))
    expect(screen.getByText(NOMBRE_REPETIDO.alumno.pediElLink)).toBeTruthy()
    await usuario.click(screen.getByRole('button', { name: NOMBRE_REPETIDO.alumno.copiarPedido }))
    expect(copiar.mock.calls[0][0]).toBe('Hola, soy Ana Paz. ¿Me pasás mi link personal de MaestrIA para volver a entrar a Matemática (4.º A)?')
    expect(await screen.findByText(NOMBRE_REPETIDO.alumno.copiado)).toBeTruthy()
    await usuario.click(screen.getByRole('button', { name: NOMBRE_REPETIDO.alumno.copiarPedido }))
    expect(await screen.findByText(NOMBRE_REPETIDO.alumno.noSeCopio)).toBeTruthy()
  })
})
