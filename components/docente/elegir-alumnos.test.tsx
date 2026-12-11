// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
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
    // Espera fija a propósito: se afirma que NO se dibuja nada y no hay evento que esperar (la lectura ya terminó o está por terminar).
    await new Promise((r) => setTimeout(r, 0))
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
