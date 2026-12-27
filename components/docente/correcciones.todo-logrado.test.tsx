// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))
import { Correcciones } from './correcciones'
import type { EnsayoParaCorregir } from '@/lib/correcciones-server'

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllGlobals()
})

const ensayo = (id: number, alumno = 'Alumna'): EnsayoParaCorregir =>
  ({
    respuestaId: id,
    alumno,
    grupo: 'Grupo',
    tarea: 'Tarea',
    consigna: 'Explicá',
    respuesta: 'Texto',
    guia: null,
    rubrica: [{ criterio: 'Claridad' }, { criterio: 'Ejemplos' }],
    sugerencia: null,
  }) as unknown as EnsayoParaCorregir

const confirmar = () => screen.getByRole('button', { name: 'Confirmar y mostrar al alumno' }) as HTMLButtonElement
const nota = () => screen.getByLabelText('Nota (0 a 10)', { exact: false }) as HTMLInputElement
const radios = (nombre: string) => screen.getAllByRole('radio', { name: nombre }) as HTMLInputElement[]
const descripcion = () => {
  const ids = confirmar().getAttribute('aria-describedby')
  return ids === null ? null : ids.split(' ').map((id) => document.getElementById(id)?.textContent).join(' ')
}

describe('L15-b · «Todo logrado»', () => {
  it('marca todos los criterios en «Logrado» y calcula la nota vacía, sin confirmar', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    render(<Correcciones inicial={[ensayo(1)]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Todo logrado: Alumna' }))
    expect(radios('Logrado').map((r) => r.checked)).toEqual([true, true])
    expect(nota().value).toBe('10')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('una nota ya cargada se respeta', () => {
    render(<Correcciones inicial={[ensayo(1)]} />)
    fireEvent.change(nota(), { target: { value: '7' } })
    fireEvent.click(screen.getByRole('button', { name: 'Todo logrado: Alumna' }))
    expect(nota().value).toBe('7')
  })

  it('después se puede cambiar un criterio', () => {
    render(<Correcciones inicial={[ensayo(1)]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Todo logrado: Alumna' }))
    fireEvent.click(radios('Parcial')[1])
    expect(radios('Logrado').map((r) => r.checked)).toEqual([true, false])
    expect(radios('Parcial').map((r) => r.checked)).toEqual([false, true])
  })

  it('cada alumno tiene el suyo y solo marca lo de ese alumno', () => {
    render(<Correcciones inicial={[ensayo(1, 'Ana'), ensayo(2, 'Beto')]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Todo logrado: Ana' }))
    expect(document.querySelectorAll('[data-ensayo="1"] input:checked')).toHaveLength(2)
    expect(document.querySelectorAll('[data-ensayo="2"] input:checked')).toHaveLength(0)
  })
})

describe('L15-b · lo que falta para confirmar (con los textos de EQC13.1, B)', () => {
  it('dice exactamente lo que falta, y aria-describedby está solo con el botón deshabilitado', () => {
    render(<Correcciones inicial={[ensayo(1)]} />)
    expect(confirmar().disabled).toBe(true)
    expect(descripcion()).toBe('Para confirmar, marcá cada criterio y escribí la nota.')

    fireEvent.change(nota(), { target: { value: '7' } })
    expect(descripcion()).toBe('Para confirmar, marcá cada criterio.')

    fireEvent.click(radios('Logrado')[0])
    expect(descripcion()).toBe('Para confirmar, marcá cada criterio.')

    fireEvent.click(radios('Logrado')[1])
    expect(confirmar().disabled).toBe(false)
    expect(confirmar().hasAttribute('aria-describedby')).toBe(false)
    expect(screen.queryByText(/^Para confirmar/)).toBeNull()
  })

  it('tras «Todo logrado» no falta nada', () => {
    render(<Correcciones inicial={[ensayo(1)]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Todo logrado: Alumna' }))
    expect(confirmar().disabled).toBe(false)
    expect(confirmar().hasAttribute('aria-describedby')).toBe(false)
  })

  it('con la nota fuera de rango no pide escribirla: el error está en el campo', () => {
    render(<Correcciones inicial={[ensayo(1)]} />)
    fireEvent.change(nota(), { target: { value: '15' } })
    expect(descripcion()).toBe('Para confirmar, marcá cada criterio. La nota va de 0 a 10.')
    fireEvent.click(screen.getByRole('button', { name: 'Todo logrado: Alumna' }))
    expect(nota().value).toBe('15')
    expect(confirmar().disabled).toBe(true)
    expect(descripcion()).toBe('La nota va de 0 a 10.')
    expect(screen.queryByText(/escribí la nota/)).toBeNull()
    expect(screen.getByText('La nota va de 0 a 10.')).toBeTruthy()
  })
})

describe('L15-b · la nota sigue a los criterios mientras no se escriba a mano (C381)', () => {
  const sugerencia = { criterios: [{ criterio: 'Claridad', nivel: 'logrado', devolucion: '' }, { criterio: 'Ejemplos', nivel: 'parcial', devolucion: '' }], nota: 8, devolucion: '' }
  const conSugerencia = () => ({ ...ensayo(1), sugerencia }) as unknown as EnsayoParaCorregir
  const todoLogrado = () => fireEvent.click(screen.getByRole('button', { name: 'Todo logrado: Alumna' }))

  it('«Todo logrado» y después un criterio en «Parcial» recalcula la nota', () => {
    render(<Correcciones inicial={[ensayo(1)]} />)
    todoLogrado()
    fireEvent.click(radios('Parcial')[1])
    expect(nota().value).toBe('7.5')
  })

  it('con los radios la nota tampoco se congela después del primer cálculo', () => {
    render(<Correcciones inicial={[ensayo(1)]} />)
    fireEvent.click(radios('Logrado')[0])
    fireEvent.click(radios('Logrado')[1])
    fireEvent.click(radios('No logrado')[1])
    expect(nota().value).toBe('5')
  })

  it('una nota escrita a mano no se pisa al cambiar un criterio ni con «Todo logrado»', () => {
    render(<Correcciones inicial={[ensayo(1)]} />)
    fireEvent.change(nota(), { target: { value: '7' } })
    todoLogrado()
    fireEvent.click(radios('Parcial')[1])
    expect(nota().value).toBe('7')
  })

  it('si borra lo escrito, vuelve a calcularse', () => {
    render(<Correcciones inicial={[ensayo(1)]} />)
    fireEvent.change(nota(), { target: { value: '7' } })
    fireEvent.change(nota(), { target: { value: '' } })
    todoLogrado()
    expect(nota().value).toBe('10')
  })

  it('con una nota sugerida, cambiar un criterio la recalcula', () => {
    render(<Correcciones inicial={[conSugerencia()]} />)
    expect(nota().value).toBe('8')
    fireEvent.click(radios('Parcial')[0])
    expect(nota().value).toBe('5')
  })

  it('con una nota sugerida, «Todo logrado» la recalcula', () => {
    render(<Correcciones inicial={[conSugerencia()]} />)
    todoLogrado()
    expect(nota().value).toBe('10')
  })

  it('«Todo logrado» sin ningún criterio que cambie deja la nota sugerida', () => {
    const todos = { ...sugerencia, criterios: sugerencia.criterios.map((c) => ({ ...c, nivel: 'logrado' })), nota: 9 }
    render(<Correcciones inicial={[{ ...ensayo(1), sugerencia: todos } as unknown as EnsayoParaCorregir]} />)
    todoLogrado()
    expect(nota().value).toBe('9')
  })

  it('un borrador recuperado sin la marca y con nota no se pisa', async () => {
    localStorage.clear()
    const primero = render(<Correcciones inicial={[ensayo(1)]} />)
    fireEvent.change(nota(), { target: { value: '6' } })
    await waitFor(() => expect(localStorage.length).toBeGreaterThan(0), { timeout: 3000 })
    primero.unmount()
    // Como lo guardaba la versión anterior.
    const clave = localStorage.key(0)!
    localStorage.setItem(clave, localStorage.getItem(clave)!.replace(/,?"notaAMano":true/, ''))
    expect(localStorage.getItem(clave)).not.toContain('notaAMano')
    render(<Correcciones inicial={[ensayo(1)]} />)
    fireEvent.click(await screen.findByRole('button', { name: /Recuperar/ }))
    todoLogrado()
    expect(nota().value).toBe('6')
  })
})

describe('L15-c · nivel de los encabezados', () => {
  const conGuia = () => ({ ...ensayo(1), guia: 'Una guía' }) as unknown as EnsayoParaCorregir
  const niveles = () => screen.getAllByRole('heading').map((h) => h.tagName)

  it('sin sección propia, la consigna es h2', () => {
    render(<Correcciones inicial={[conGuia()]} />)
    expect(niveles()).toEqual(['H2', 'H3', 'H3', 'H3', 'H4'])
  })

  it('dentro de «Respuestas largas», todo baja un nivel', () => {
    render(<Correcciones inicial={[conGuia()]} nivelDeConsigna={3} />)
    expect(niveles()).toEqual(['H3', 'H4', 'H4', 'H4', 'H5'])
  })
})
