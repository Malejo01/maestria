// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BuscadorEnLaBarra, LupaDelBuscador, olvidarLecturasDelBuscador } from './buscador-de-la-barra'
import { BUSCADOR_DE_LA_BARRA as T } from '@/lib/textos'
import { leerRecorrido, almacenDeSesion } from '@/lib/recorrido'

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
  if (url === '/api/teacher/quizzes') return Response.json(TAREAS)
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
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

const campo = () => screen.getByRole('combobox', { name: T.etiqueta })

async function escribir(texto: string) {
  const usuario = userEvent.setup()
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
    expect(pedidos).toEqual(expect.arrayContaining(['/api/teacher/alumnos', '/api/teacher/programs', '/api/teacher/quizzes']))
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
    const usuario = userEvent.setup()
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
    const usuario = userEvent.setup()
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
