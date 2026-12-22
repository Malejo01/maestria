// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import { ElegirAlumnos, type QuienRecibe } from './elegir-alumnos'
import { MANDAR_A_ALUMNOS as T } from '@/lib/textos'

/** AS2 · El selector «Todo el grupo» / «Elegir alumnos», sobre un servidor simulado. */
const ALUMNOS = [
  { clave: 'u:u1', userId: 'u1', invitacionId: null, nombre: 'Mónica Pérez', pendiente: false },
  { clave: 'u:u2', userId: 'u2', invitacionId: null, nombre: 'Álvaro Núñez', pendiente: false },
  { clave: 'i:7', userId: null, invitacionId: 7, nombre: 'Camila Ríos', pendiente: true },
]
let respuesta: Record<string, unknown>
let ultimo: QuienRecibe | null

beforeEach(() => {
  ultimo = null
  respuesta = { disponible: true, permitido: true, alumnos: ALUMNOS }
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => respuesta })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const dibujar = () => render(<ElegirAlumnos grupoId={9} onCambio={(q) => (ultimo = q)} />)
const elegirAlumnos = async () => {
  const radio = (await screen.findByLabelText(T.quien.elegirAlumnos)) as HTMLInputElement
  // LS212: el radio existe antes de que termine de leerse la lista y mientras tanto está deshabilitado; un clic ahí no hace nada.
  await waitFor(() => expect(radio.disabled).toBe(false))
  fireEvent.click(radio)
}

describe('ElegirAlumnos (BD6) · nombres accesibles', () => {
  it('cada radio tiene nombre y el grupo también', async () => {
    dibujar()
    expect(await screen.findByRole('radio', { name: T.quien.todoElGrupo })).toBeTruthy()
    expect(screen.getByRole('radio', { name: T.quien.elegirAlumnos })).toBeTruthy()
    expect(screen.getByRole('group', { name: T.quien.leyenda })).toBeTruthy()
    for (const radio of screen.getAllByRole('radio')) expect(radio.id).not.toBe('')
  })
})

describe('ElegirAlumnos (AS2)', () => {
  it('por defecto es todo el grupo, sin destinatarios', async () => {
    dibujar()
    await screen.findByLabelText(T.quien.todoElGrupo)
    await waitFor(() => expect(ultimo).toMatchObject({ todoElGrupo: true, destinatarios: [], elegidos: 0 }))
  })

  it('sin la 052 no dibuja nada', async () => {
    respuesta = { disponible: false, permitido: false, alumnos: [] }
    const { container } = dibujar()
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    // Se vacían las promesas pendientes: se afirma que NO se dibuja nada y no hay evento que esperar.
    await vaciarPromesas()
    expect(container.textContent).toBe('')
  })

  it('con «Elegir alumnos»: lista con casillas, la invitación marcada y contador en 0', async () => {
    dibujar()
    await elegirAlumnos()
    expect(await screen.findByLabelText(T.lista.alumnoAria('Mónica Pérez'))).toBeTruthy()
    expect(screen.getByText(T.lista.invitado)).toBeTruthy()
    expect(screen.getByText(T.lista.elegidos(0))).toBeTruthy()
    expect(ultimo).toMatchObject({ todoElGrupo: false, destinatarios: [], elegidos: 0 })
  })

  it('el buscador ignora mayúsculas y tildes; elegir cuenta y arma los destinatarios', async () => {
    dibujar()
    await elegirAlumnos()
    fireEvent.change(await screen.findByLabelText(T.lista.buscar), { target: { value: 'NUNEZ' } })
    expect(screen.queryByLabelText(T.lista.alumnoAria('Mónica Pérez'))).toBeNull()
    fireEvent.click(screen.getByLabelText(T.lista.alumnoAria('Álvaro Núñez')))
    expect(screen.getByText(T.lista.elegidos(1))).toBeTruthy()
    fireEvent.change(screen.getByLabelText(T.lista.buscar), { target: { value: '' } })
    fireEvent.click(screen.getByLabelText(T.lista.alumnoAria('Camila Ríos')))
    await waitFor(() => expect(ultimo).toMatchObject({ todoElGrupo: false, destinatarios: [{ userId: 'u2' }, { invitacionId: 7 }], elegidos: 2 }))
  })

  it('sin coincidencias lo dice', async () => {
    dibujar()
    await elegirAlumnos()
    fireEvent.change(await screen.findByLabelText(T.lista.buscar), { target: { value: 'zzz' } })
    expect(screen.getByText(T.lista.sinCoincidencias('zzz'))).toBeTruthy()
  })

  it('en el plan Aula la opción está desactivada y dice por qué', async () => {
    respuesta = { disponible: true, permitido: false, alumnos: ALUMNOS }
    dibujar()
    const radio = (await screen.findByLabelText(T.quien.elegirAlumnos)) as HTMLInputElement
    expect(radio.disabled).toBe(true)
    expect(screen.getByText(T.quien.soloParticular)).toBeTruthy()
  })

  it('AS8 · un grupo sin alumnos ni invitaciones no dibuja «A quién» y avisa que está vacío', async () => {
    respuesta = { disponible: true, permitido: true, alumnos: [] }
    const { container } = dibujar()
    await waitFor(() => expect(ultimo?.vacio).toBe(true))
    expect(container.textContent).toBe('')
    expect(screen.queryByText(T.quien.leyenda)).toBeNull()
  })

  it('AS8 · el hueco de la lista tiene altura mínima: al buscar sin coincidencias no se achica el diálogo', async () => {
    dibujar()
    await elegirAlumnos()
    fireEvent.change(await screen.findByLabelText(T.lista.buscar), { target: { value: 'zzz' } })
    expect(screen.getByText(T.lista.sinCoincidencias('zzz')).parentElement?.className).toMatch(/min-h-/)
  })

  it('AS7b · mientras carga avisa «cargando» y después lo baja, con los nombres', async () => {
    dibujar()
    expect(ultimo?.cargando).toBe(true)
    await elegirAlumnos()
    await waitFor(() => expect(ultimo?.cargando).toBe(false))
    fireEvent.click(await screen.findByLabelText(T.lista.alumnoAria('Camila Ríos')))
    await waitFor(() => expect(ultimo?.nombres).toEqual(['Camila Ríos']))
  })

  it('AS7b · al buscar, los elegidos siguen arriba y se pueden sacar desde ahí', async () => {
    dibujar()
    await elegirAlumnos()
    fireEvent.click(await screen.findByLabelText(T.lista.alumnoAria('Mónica Pérez')))
    fireEvent.change(screen.getByLabelText(T.lista.buscar), { target: { value: 'nunez' } })
    // Mónica ya no está en la lista filtrada, pero sigue entre los elegidos.
    expect(screen.queryByLabelText(T.lista.alumnoAria('Mónica Pérez'))).toBeNull()
    expect(screen.getByText(T.lista.elegidosArriba)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: T.lista.sacarA('Mónica Pérez') }))
    expect(screen.getByText(T.lista.elegidos(0))).toBeTruthy()
    expect(screen.queryByText(T.lista.elegidosArriba)).toBeNull()
  })
})

describe('ElegirAlumnos (CE2 · CE4)', () => {
  const CON_CONTEXTO = [
    { clave: 'u:u1', userId: 'u1', invitacionId: null, nombre: 'Mónica Pérez', pendiente: false, temaFlojo: 'Ecuaciones', flojos: ['Ecuaciones'], ultimaVez: '2026-12-10T15:00:00.000Z' },
    { clave: 'u:u2', userId: 'u2', invitacionId: null, nombre: 'Álvaro Núñez', pendiente: false, temaFlojo: null, flojos: [], ultimaVez: null },
    { clave: 'u:u3', userId: 'u3', invitacionId: null, nombre: 'Berta Sosa', pendiente: false, temaFlojo: null, flojos: ['Fracciones'], ultimaVez: '2026-12-11T15:00:00.000Z' },
  ]

  it('con un alumno pedido, abre en «Elegir alumnos» con ese alumno marcado', async () => {
    respuesta = { disponible: true, permitido: true, alumnos: CON_CONTEXTO }
    render(<ElegirAlumnos grupoId={9} onCambio={(q) => (ultimo = q)} preElegido="u2" />)
    await waitFor(() => expect(ultimo).toMatchObject({ todoElGrupo: false, elegidos: 1, destinatarios: [{ userId: 'u2' }] }))
    expect((screen.getByRole('radio', { name: T.quien.elegirAlumnos }) as HTMLInputElement).checked).toBe(true)
  })

  it('un alumno que no es del grupo se ignora: todo el grupo, sin ruido', async () => {
    respuesta = { disponible: true, permitido: true, alumnos: CON_CONTEXTO }
    render(<ElegirAlumnos grupoId={9} onCambio={(q) => (ultimo = q)} preElegido="ajeno" />)
    await screen.findByLabelText(T.quien.todoElGrupo)
    await waitFor(() => expect(ultimo).toMatchObject({ todoElGrupo: true, elegidos: 0 }))
  })

  it('junto a cada nombre: su tema flojo y su última actividad', async () => {
    respuesta = { disponible: true, permitido: true, alumnos: CON_CONTEXTO }
    render(<ElegirAlumnos grupoId={9} onCambio={(q) => (ultimo = q)} />)
    await elegirAlumnos()
    expect((await screen.findAllByText(T.lista.flojoEn('Ecuaciones'))).length).toBe(1)
    expect(screen.getAllByText(/^Última actividad: /).length).toBe(2)
    expect(screen.getByText(T.lista.sinActividad)).toBeTruthy()
  })

  it('«Elegir a los que andan flojos en estos temas» marca a los flojos en los temas de la tarea', async () => {
    respuesta = { disponible: true, permitido: true, alumnos: CON_CONTEXTO }
    render(<ElegirAlumnos grupoId={9} onCambio={(q) => (ultimo = q)} temasDeLaTarea={['ecuaciones', 'Fracciones']} />)
    await elegirAlumnos()
    fireEvent.click(await screen.findByRole('button', { name: T.lista.elegirFlojos }))
    await waitFor(() => expect(ultimo).toMatchObject({ elegidos: 2, destinatarios: [{ userId: 'u1' }, { userId: 'u3' }] }))
  })

  it('sin nadie flojo en esos temas, el enlace no aparece', async () => {
    respuesta = { disponible: true, permitido: true, alumnos: CON_CONTEXTO }
    render(<ElegirAlumnos grupoId={9} onCambio={(q) => (ultimo = q)} temasDeLaTarea={['Geometría']} />)
    await elegirAlumnos()
    expect(screen.queryByRole('button', { name: T.lista.elegirFlojos })).toBeNull()
  })
})

describe('ElegirAlumnos (CE2) · «Empieza flojo en …»', () => {
  it('quien solo empieza flojo lo dice distinto de «Flojo en …»', async () => {
    respuesta = { disponible: true, permitido: true, alumnos: [{ clave: 'u:u1', userId: 'u1', invitacionId: null, nombre: 'Mónica Pérez', pendiente: false, temaFlojo: null, temaEmpiezaFlojo: 'Ecuaciones', flojos: ['Ecuaciones'], ultimaVez: null }] }
    render(<ElegirAlumnos grupoId={9} onCambio={(q) => (ultimo = q)} />)
    await elegirAlumnos()
    expect(await screen.findByText(T.lista.empiezaFlojoEn('Ecuaciones'))).toBeTruthy()
    expect(screen.queryByText(T.lista.flojoEn('Ecuaciones'))).toBeNull()
  })
})

describe('ElegirAlumnos (CE7b)', () => {
  it('la línea nombra los temas flojos y los que empiezan flojo, con tope de 2 y «y N más»', async () => {
    respuesta = {
      disponible: true,
      permitido: true,
      alumnos: [
        { clave: 'u:u1', userId: 'u1', invitacionId: null, nombre: 'Mónica Pérez', pendiente: false, temasFlojo: ['Ecuaciones'], temasEmpiezanFlojo: ['Proporcionalidad'], flojos: ['Ecuaciones', 'Proporcionalidad'], ultimaVez: null },
        { clave: 'u:u2', userId: 'u2', invitacionId: null, nombre: 'Álvaro Núñez', pendiente: false, temasFlojo: ['A', 'B', 'C'], temasEmpiezanFlojo: [], flojos: ['A', 'B', 'C'], ultimaVez: null },
      ],
    }
    render(<ElegirAlumnos grupoId={9} onCambio={(q) => (ultimo = q)} />)
    await elegirAlumnos()
    expect(await screen.findByText('Flojo en Ecuaciones · Empieza flojo en Proporcionalidad')).toBeTruthy()
    expect(screen.getByText('Flojo en A y B y 1 más')).toBeTruthy()
  })

  it('una tarea que ya se mandó a algunos abre en «Elegir alumnos» con ellos marcados', async () => {
    respuesta = { disponible: true, permitido: true, alumnos: ALUMNOS, anteriores: ['u:u2', 'i:7', 'u:borrado'] }
    render(<ElegirAlumnos grupoId={9} onCambio={(q) => (ultimo = q)} tareaId={55} />)
    await waitFor(() => expect(ultimo).toMatchObject({ todoElGrupo: false, elegidos: 2, destinatarios: [{ userId: 'u2' }, { invitacionId: 7 }] }))
    expect((screen.getByRole('radio', { name: T.quien.elegirAlumnos }) as HTMLInputElement).checked).toBe(true)
    expect((fetch as unknown as { mock: { calls: string[][] } }).mock.calls[0][0]).toBe('/api/teacher/classrooms/9/destinatarios?tarea=55')
  })

  it('sin entregas anteriores, o con un alumno pedido desde la ficha, no cambia nada', async () => {
    respuesta = { disponible: true, permitido: true, alumnos: ALUMNOS, anteriores: [] }
    const { unmount } = render(<ElegirAlumnos grupoId={9} onCambio={(q) => (ultimo = q)} tareaId={55} />)
    await screen.findByLabelText(T.quien.todoElGrupo)
    await waitFor(() => expect(ultimo).toMatchObject({ todoElGrupo: true }))
    unmount()
    respuesta = { disponible: true, permitido: true, alumnos: ALUMNOS, anteriores: ['u:u2'] }
    render(<ElegirAlumnos grupoId={9} onCambio={(q) => (ultimo = q)} tareaId={55} preElegido="u1" />)
    await waitFor(() => expect(ultimo).toMatchObject({ todoElGrupo: false, destinatarios: [{ userId: 'u1' }] }))
  })
})

describe('ElegirAlumnos · EQB16.4, decisión 20', () => {
  for (const modalidad of ['particular', 'curso', null] as const) {
    const particular = modalidad === 'particular'

    it(`${modalidad ?? 'sin leer'}: si no se pueden traer los alumnos`, async () => {
      vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => null })))
      render(<ElegirAlumnos grupoId={9} modalidad={modalidad} onCambio={() => {}} />)
      expect((await screen.findByRole('alert')).textContent).toBe(particular ? T.lista.noSeLeyoParticular : T.lista.noSeLeyo)
      expect(screen.queryByRole('radio', { name: T.quien.todoElGrupo }) === null).toBe(modalidad !== null)
    })

    it(`${modalidad ?? 'sin leer'}: si nadie coincide con la búsqueda`, async () => {
      render(<ElegirAlumnos grupoId={9} modalidad={modalidad} onCambio={() => {}} />)
      await elegirAlumnos()
      fireEvent.change(screen.getByLabelText(T.lista.buscar), { target: { value: 'zzz' } })
      expect(screen.getByText(particular ? T.lista.sinCoincidenciasParticular('zzz') : T.lista.sinCoincidencias('zzz'))).toBeTruthy()
    })
  }
})
