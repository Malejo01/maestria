// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BuscadorEnLaBarra, LupaDelBuscador, olvidarLecturasDelBuscador } from './buscador-de-la-barra'
import { BUSCADOR_DE_LA_BARRA as T, COMO_HAGO } from '@/lib/textos'
import { leerRecorrido, almacenDeSesion } from '@/lib/recorrido'
import { dejarPasar } from '@/tests/lib/turnos'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }), usePathname: () => '/teacher', useSearchParams: () => new URLSearchParams() }))

const ALUMNOS = {
  alumnos: [
    { clave: 'u1', userId: 'u1', pendiente: null, nombre: 'Mónica Pérez', pertenencias: [] },
    { clave: 'u2', userId: 'u2', pendiente: null, nombre: 'Lucas Monteverde', pertenencias: [] },
    { clave: 'i1', userId: null, pendiente: { invitacionId: 4, codigo: 'ABC' }, nombre: 'Beto Ruiz', pertenencias: [] },
  ],
}
const PROGRAMAS = { programs: [{ id: 3, subjectName: 'Matemática 2.º año' }] }
const TAREAS = { quizzes: [{ id: 9, title: 'Fracciones: suma y resta', subject_name: 'Matemática' }] }

let respuestaDeLaIA: { status?: number; cuerpo: unknown } = { cuerpo: {} }
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  if (url === '/api/teacher/alumnos') return Response.json(ALUMNOS)
  if (url === '/api/teacher/programs') return Response.json(PROGRAMAS)
  if (url === '/api/teacher/quizzes?resumen=1') return Response.json(TAREAS)
  if (url === '/api/ayuda/como-hago' && init?.method === 'POST') return Response.json(respuestaDeLaIA.cuerpo, { status: respuestaDeLaIA.status ?? 200 })
  return new Response('{}', { status: 404 })
})

beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.setPointerCapture = () => {}
  Element.prototype.releasePointerCapture = () => {}
  Element.prototype.scrollIntoView = () => {}
})
beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  window.sessionStorage.clear()
  // La lectura de datos se guarda un minuto: cada test arranca sin ella.
  olvidarLecturasDelBuscador()
})
afterEach(async () => {
  cleanup()
  // Radix programa un timer al cerrar un diálogo: se le da un turno para que corra antes del teardown (LS8).
  if (!vi.isFakeTimers()) await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

const campo = () => screen.getByRole('combobox', { name: T.etiqueta })

async function escribir(texto: string) {
  const usuario = userEvent.setup({ delay: null })
  render(<BuscadorEnLaBarra />)
  await usuario.click(campo())
  await usuario.type(campo(), texto)
  return usuario
}

describe('«¿Qué querés hacer?» en la barra (AT1)', () => {
  it('es un combobox con lista: placeholder, listbox y opciones', async () => {
    await escribir('monica')
    expect(campo().getAttribute('placeholder')).toBe('¿Qué querés hacer?')
    expect(campo().getAttribute('aria-autocomplete')).toBe('list')
    const lista = await screen.findByRole('listbox', { name: T.lista })
    expect(campo().getAttribute('aria-controls')).toBe(lista.id)
    expect(campo().getAttribute('aria-expanded')).toBe('true')
    const opcion = await within(lista).findByRole('option', { name: /Mónica Pérez/ })
    expect(opcion).toBeTruthy()
  })

  it('pide alumnos, materias y tareas la primera vez que se abre, y sirve sin tildes', async () => {
    await escribir('MONICA')
    await screen.findByRole('option', { name: /Mónica Pérez/ })
    const pedidos = fetchMock.mock.calls.map(([url]) => url)
    expect(pedidos).toEqual(expect.arrayContaining(['/api/teacher/alumnos', '/api/teacher/programs', '/api/teacher/quizzes?resumen=1']))
    // LS383: la lista del buscador no necesita las preguntas de cada tarea.
    expect(pedidos).not.toContain('/api/teacher/quizzes')
  })

  it('busca a la vez alumnos, tareas, materias y ayuda, cada grupo con su título', async () => {
    await escribir('mat')
    await screen.findByRole('option', { name: /Matemática 2\.º año/ })
    await screen.findByRole('option', { name: /Fracciones/ })
    expect(screen.getByText('Materias')).toBeTruthy()
    expect(screen.getByText('Tareas')).toBeTruthy()
  })

  it('flechas y Enter: abre la ficha del alumno marcado', async () => {
    const usuario = await escribir('monica')
    await screen.findByRole('option', { name: /Mónica Pérez/ })
    await usuario.keyboard('{ArrowDown}')
    expect(campo().getAttribute('aria-activedescendant')).toBe(screen.getAllByRole('option')[0].id)
    expect(screen.getAllByRole('option')[0].getAttribute('aria-selected')).toBe('true')
    await usuario.keyboard('{Enter}')
    expect(push).toHaveBeenCalledWith('/teacher/alumnos/u1')
  })

  it('un solo resultado: Enter lo abre sin marcar nada; una invitación lleva a la suya', async () => {
    const usuario = await escribir('beto')
    await screen.findByRole('option', { name: /Beto Ruiz/ })
    await usuario.keyboard('{Enter}')
    expect(push).toHaveBeenCalledWith('/teacher/alumnos/invitacion/4')
  })

  it('Escape cierra la lista y después borra lo escrito', async () => {
    const usuario = await escribir('monica')
    await screen.findByRole('option', { name: /Mónica Pérez/ })
    await usuario.keyboard('{Escape}')
    expect(campo().getAttribute('aria-expanded')).toBe('false')
    expect((campo() as HTMLInputElement).value).toBe('monica')
    await usuario.keyboard('{Escape}')
    expect((campo() as HTMLInputElement).value).toBe('')
  })

  it('una acción de la ayuda arma el recorrido y lleva a su pantalla', async () => {
    const usuario = await escribir('imprimir tarea')
    const opcion = await screen.findByRole('option', { name: /Imprimir una tarea en papel/ })
    await usuario.click(opcion)
    expect(push).toHaveBeenCalledWith('/teacher?seccion=tareas')
    expect(leerRecorrido(almacenDeSesion())?.pasos[0]).toMatchObject({ objetivo: 'tareas-guardadas' })
  })

  it('sin coincidencias queda «Preguntarle a la ayuda» y la respuesta aparece sin salir del buscador', async () => {
    respuestaDeLaIA = {
      cuerpo: { respuesta: 'Tocá «Mandar a mi grupo» en la tarea.', accion: 'mandar-tarea', articulo: null, sabe: true },
    }
    const usuario = await escribir('como le aviso a la mama de lucas')
    const preguntar = await screen.findByRole('option', { name: /Preguntarle a la ayuda/ })
    await usuario.click(preguntar)
    expect(await screen.findByText('Tocá «Mandar a mi grupo» en la tarea.')).toBeTruthy()
    const pedido = fetchMock.mock.calls.find(([url]) => url === '/api/ayuda/como-hago')!
    expect(JSON.parse(String((pedido[1] as RequestInit).body))).toEqual({ pregunta: 'como le aviso a la mama de lucas' })
    await usuario.click(screen.getByRole('button', { name: 'Mostrame dónde' }))
    expect(push).toHaveBeenCalledWith('/teacher?seccion=tareas')
    expect(leerRecorrido(almacenDeSesion())?.pasos[0]).toMatchObject({ objetivo: 'asignar' })
  })

  it('si la ayuda no sabe, lo dice y ofrece «Algo no anduvo»', async () => {
    respuestaDeLaIA = { cuerpo: { respuesta: 'No sé.', accion: null, articulo: null, sabe: false } }
    const usuario = await escribir('zzz qqq')
    await usuario.keyboard('{Enter}')
    expect(await screen.findByText(/no lo sé contestar/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Algo no anduvo' })).toBeTruthy()
  })

  it('si el tope del día se acabó, muestra el texto amable del servidor', async () => {
    respuestaDeLaIA = { status: 429, cuerpo: { error: 'Hoy ya hiciste muchas preguntas.', rateLimited: true } }
    const usuario = await escribir('zzz qqq')
    await usuario.keyboard('{Enter}')
    expect(await screen.findByText('Hoy ya hiciste muchas preguntas.')).toBeTruthy()
  })
})

describe('la lupa del celular y el atajo «/» (AT1)', () => {
  it('la lupa mide 44 px y abre el buscador a pantalla completa con el campo enfocado', async () => {
    const usuario = userEvent.setup({ delay: null })
    render(<LupaDelBuscador />)
    const lupa = screen.getByRole('button', { name: T.abrir })
    expect(lupa.className).toMatch(/size-11/)
    await usuario.click(lupa)
    const dialogo = await screen.findByRole('dialog')
    const caja = within(dialogo).getByRole('combobox', { name: T.etiqueta })
    await waitFor(() => expect(document.activeElement).toBe(caja))
    await usuario.type(caja, 'monica')
    await within(dialogo).findByRole('option', { name: /Mónica Pérez/ })
  })

  it('«/» abre el buscador (aquí, sin campo a la vista, el de pantalla completa) salvo que se escriba en otro campo', async () => {
    const usuario = userEvent.setup({ delay: null })
    render(
      <>
        <input aria-label="otro campo" />
        <BuscadorEnLaBarra />
        <LupaDelBuscador />
      </>,
    )
    await usuario.click(screen.getByLabelText('otro campo'))
    await usuario.keyboard('/')
    expect(screen.queryByRole('dialog')).toBeNull()
    await usuario.click(document.body)
    await usuario.keyboard('/')
    expect(await screen.findByRole('dialog')).toBeTruthy()
  })
})

describe('AT6a · respuesta que no se sale del ancho, páginas, vacío y foco', () => {
  const PREGUNTA_LARGA = 'como le aviso a la mama de lucas que no vino a la clase de la semana pasada porque estaba enfermo'
  const RESPUESTA_LARGA = 'Tocá «Mandar a mi grupo» en la tarea: '.repeat(6) + 'Supercalifragilisticoespialidosoextraordinariamente'

  it('el texto, «Mostrame dónde» y la guía cortan renglón (390 y 1280) y el contenedor no se desborda', async () => {
    respuestaDeLaIA = {
      cuerpo: { respuesta: RESPUESTA_LARGA, accion: 'mandar-tarea', articulo: { slug: 'armar-una-tarea', titulo: 'Armar una tarea nueva con muchos temas distintos' }, sabe: true },
    }
    const usuario = await escribir(PREGUNTA_LARGA)
    await usuario.click(await screen.findByRole('option', { name: /Preguntarle a la ayuda/ }))
    const texto = await screen.findByText(RESPUESTA_LARGA)
    for (const clase of ['min-w-0', 'break-words', 'whitespace-normal']) expect(texto.className, clase).toContain(clase)
    const mostrar = screen.getByRole('button', { name: 'Mostrame dónde' })
    const guia = screen.getByRole('link', { name: /Leer la guía/ })
    for (const boton of [mostrar, guia]) for (const clase of ['w-full', 'text-left', 'whitespace-normal']) expect(boton.className, clase).toContain(clase)
    const contenedor = texto.closest('[data-buscador-respuesta]')!.parentElement!.parentElement!
    expect(contenedor.className).toContain('overflow-x-hidden')
  })

  it('«Pensando…» aparece en el primer instante, antes de que conteste la ayuda', async () => {
    let soltar: (r: Response) => void = () => {}
    fetchMock.mockImplementationOnce(async () => new Response('{}', { status: 404 }))
    fetchMock.mockImplementationOnce(async () => new Response('{}', { status: 404 }))
    fetchMock.mockImplementationOnce(async () => new Response('{}', { status: 404 }))
    const usuario = await escribir('zzz qqq')
    fetchMock.mockImplementationOnce(() => new Promise<Response>((r) => (soltar = r)))
    await usuario.keyboard('{Enter}')
    expect(await screen.findByText('Pensando…')).toBeTruthy()
    soltar(Response.json({ respuesta: 'Listo.', accion: 'mandar-tarea', articulo: null, sabe: true }))
    expect(await screen.findByText('Listo.')).toBeTruthy()
  })

  it('LS124a · «Pensando…» y «ya tenés la respuesta» se anuncian por la región que ya estaba montada, no por el bloque que nace con la respuesta', async () => {
    let soltar: (r: Response) => void = () => {}
    fetchMock.mockImplementationOnce(async () => new Response('{}', { status: 404 }))
    fetchMock.mockImplementationOnce(async () => new Response('{}', { status: 404 }))
    fetchMock.mockImplementationOnce(async () => new Response('{}', { status: 404 }))
    const usuario = await escribir('zzz qqq')
    const region = screen.getAllByRole('status').find((n) => n.className.includes('sr-only')) as HTMLElement
    expect(region).toBeTruthy()
    fetchMock.mockImplementationOnce(() => new Promise<Response>((r) => (soltar = r)))
    await usuario.keyboard('{Enter}')
    await screen.findByText('Pensando…')
    expect(region.textContent).toBe(T.buscandoLaRespuesta)
    soltar(Response.json({ respuesta: 'Listo.', accion: 'mandar-tarea', articulo: null, sabe: true }))
    expect(await screen.findByText('Listo.')).toBeTruthy()
    expect(region.textContent).toBe(T.respuestaLista)
    expect(document.querySelector('[data-buscador-respuesta]')?.parentElement?.hasAttribute('aria-live')).toBe(false)
  })

  it('LS124a2 · sin respuesta, la región no dice «ya tenés la respuesta»', async () => {
    fetchMock.mockImplementationOnce(async () => new Response('{}', { status: 404 }))
    fetchMock.mockImplementationOnce(async () => new Response('{}', { status: 404 }))
    fetchMock.mockImplementationOnce(async () => new Response('{}', { status: 404 }))
    const usuario = await escribir('zzz qqq')
    const region = screen.getAllByRole('status').find((n) => n.className.includes('sr-only')) as HTMLElement
    fetchMock.mockImplementationOnce(async () => Response.json({ respuesta: '', accion: null, articulo: null, sabe: false }))
    await usuario.keyboard('{Enter}')
    await screen.findByText(COMO_HAGO.noSe)
    expect(region.textContent).toBe(T.sinRespuestaLista)
    expect(region.textContent).not.toBe(T.respuestaLista)
  })

  it('la sección «Páginas»: subtítulo «Página», acción «Ir» y lleva al destino', async () => {
    const usuario = await escribir('avisos')
    const fila = await screen.findByRole('option', { name: /Mails que recibís/ })
    expect(screen.getByText('Páginas')).toBeTruthy()
    expect(within(fila).getByText('Página')).toBeTruthy()
    expect(within(fila).getByText('Ir')).toBeTruthy()
    await usuario.click(fila)
    expect(push).toHaveBeenCalledWith('/cuenta/avisos')
  })

  it('«Ver los N alumnos» aparece cuando hay más de cinco y lleva a la lista', async () => {
    const muchos = Array.from({ length: 8 }, (_, i) => ({ clave: `m${i}`, userId: `m${i}`, pendiente: null, nombre: `Pablo ${i}`, pertenencias: [] }))
    fetchMock.mockImplementationOnce(async () => Response.json({ alumnos: muchos }))
    const usuario = await escribir('pablo')
    const fila = await screen.findByRole('option', { name: /Ver los 8 alumnos/ })
    await usuario.click(fila)
    expect(push).toHaveBeenCalledWith('/teacher?seccion=alumnos&vista=alumnos&buscar=pablo')
  })

  it('vacío: «Probá con:» y cuatro atajos tocables que arman el recorrido', async () => {
    const usuario = userEvent.setup({ delay: null })
    render(<BuscadorEnLaBarra />)
    expect(screen.queryByText('Probá con:')).toBeNull()
    await usuario.click(campo())
    expect(await screen.findByText('Probá con:')).toBeTruthy()
    const nombres = ['Imprimir una tarea', 'Mandarle una tarea a un alumno', 'Ver quién no la hizo', 'Agregar un alumno']
    for (const n of nombres) expect(screen.getByRole('option', { name: n })).toBeTruthy()
    await usuario.click(screen.getByRole('option', { name: 'Ver quién no la hizo' }))
    expect(push).toHaveBeenCalledWith('/teacher?seccion=alumnos&vista=grupos')
    expect(leerRecorrido(almacenDeSesion())?.pasos[0]).toMatchObject({ objetivo: 'lista-de-grupos' })
  })

  describe('EQB6.4 · las sugerencias son opciones del listbox', () => {
    it('aria-expanded refleja el estado y las flechas mueven aria-activedescendant', async () => {
      const usuario = userEvent.setup({ delay: null })
      render(<BuscadorEnLaBarra />)
      expect(campo().getAttribute('aria-expanded')).toBe('false')
      await usuario.click(campo())
      expect(campo().getAttribute('aria-expanded')).toBe('true')
      const lista = screen.getByRole('listbox', { name: T.probaCon })
      expect(campo().getAttribute('aria-controls')).toBe(lista.id)
      const opciones = within(lista).getAllByRole('option')
      expect(opciones).toHaveLength(4)
      expect(campo().getAttribute('aria-activedescendant')).toBeNull()
      await usuario.keyboard('{ArrowDown}')
      expect(campo().getAttribute('aria-activedescendant')).toBe(opciones[0].id)
      await usuario.keyboard('{ArrowDown}')
      expect(campo().getAttribute('aria-activedescendant')).toBe(opciones[1].id)
      await usuario.keyboard('{ArrowUp}')
      expect(campo().getAttribute('aria-activedescendant')).toBe(opciones[0].id)
      expect(opciones[0].getAttribute('aria-selected')).toBe('true')
      expect(document.activeElement).toBe(campo())
    })

    it('Enter elige la opción marcada', async () => {
      const usuario = userEvent.setup({ delay: null })
      render(<BuscadorEnLaBarra />)
      await usuario.click(campo())
      await usuario.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{Enter}')
      expect(push).toHaveBeenCalledWith('/teacher?seccion=alumnos&vista=grupos')
    })

    it('Escape cierra: aria-expanded vuelve a false y el foco queda en el campo', async () => {
      const usuario = userEvent.setup({ delay: null })
      render(<BuscadorEnLaBarra />)
      await usuario.click(campo())
      await usuario.keyboard('{ArrowDown}{Escape}')
      expect(campo().getAttribute('aria-expanded')).toBe('false')
      expect(campo().getAttribute('aria-activedescendant')).toBeNull()
      expect(document.activeElement).toBe(campo())
    })

    it('al salir con Tab y volver, no queda ninguna opción activa', async () => {
      const usuario = userEvent.setup({ delay: null })
      render(
        <>
          <BuscadorEnLaBarra />
          <button type="button">Siguiente</button>
        </>,
      )
      await usuario.click(campo())
      await usuario.keyboard('{ArrowDown}')
      expect(campo().getAttribute('aria-activedescendant')).not.toBeNull()
      await usuario.tab()
      await usuario.tab({ shift: true })
      expect(document.activeElement).toBe(campo())
      expect(campo().getAttribute('aria-activedescendant')).toBeNull()
      await usuario.keyboard('{Enter}')
      expect(push).not.toHaveBeenCalled()
    })

    it('Tab sale del buscador en un solo paso (las opciones no son paradas)', async () => {
      const usuario = userEvent.setup({ delay: null })
      render(
        <>
          <BuscadorEnLaBarra />
          <button type="button">Siguiente</button>
        </>,
      )
      await usuario.click(campo())
      await usuario.tab()
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Siguiente' }))
      expect(campo().getAttribute('aria-expanded')).toBe('false')
    })
  })

  it('Escape en el campo no manda el foco a «body»: queda en el campo', async () => {
    const usuario = userEvent.setup({ delay: null })
    render(<BuscadorEnLaBarra />)
    await usuario.click(campo())
    await usuario.keyboard('{Escape}')
    expect(document.activeElement).toBe(campo())
    expect(screen.queryByText('Probá con:')).toBeNull()
  })

  it('Escape en la pantalla completa devuelve el foco a la lupa', async () => {
    const usuario = userEvent.setup({ delay: null })
    render(<LupaDelBuscador />)
    const lupa = screen.getByRole('button', { name: T.abrir })
    await usuario.click(lupa)
    await screen.findByRole('dialog')
    await usuario.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(lupa))
  })
})

/** EQD9.1 · Si lo elegido lleva a otra pantalla, el diálogo no le saca el foco a lo que esa pantalla enfoque. */
describe('EQD9.1 · al cerrarse el buscador a pantalla completa', () => {
  async function elegirEnElCelular(texto: string, opcion: RegExp) {
    const usuario = userEvent.setup({ delay: null })
    render(<LupaDelBuscador />)
    const lupa = screen.getByRole('button', { name: T.abrir })
    await usuario.click(lupa)
    const dialogo = await screen.findByRole('dialog')
    await usuario.type(within(dialogo).getByRole('combobox', { name: T.etiqueta }), texto)
    const fila = await within(dialogo).findByRole('option', { name: opcion })
    const foco = vi.spyOn(lupa, 'focus')
    await usuario.click(fila)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    // Radix devuelve el foco en un turno posterior al cierre.
    await dejarPasar(20)
    return { usuario, lupa, foco }
  }

  it.each([
    ['fracciones', /Fracciones: suma y resta/],
    ['imprimir tarea', /Imprimir una tarea en papel/],
  ])('«%s» navega y el foco no vuelve a la lupa', async (texto, opcion) => {
    const { foco } = await elegirEnElCelular(texto, opcion)
    expect(push).toHaveBeenCalled()
    expect(foco).not.toHaveBeenCalled()
  })

  it('después de navegar, Escape vuelve a dejarlo en la lupa', async () => {
    const { usuario, lupa } = await elegirEnElCelular('fracciones', /Fracciones: suma y resta/)
    await usuario.click(lupa)
    await screen.findByRole('dialog')
    await usuario.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(lupa))
  })
})
