// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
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
  const id = confirmar().getAttribute('aria-describedby')
  return id === null ? null : document.getElementById(id)?.textContent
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

  it('una nota sugerida también se respeta', () => {
    const sugerencia = { criterios: [{ criterio: 'Claridad', nivel: 'parcial', devolucion: '' }, { criterio: 'Ejemplos', nivel: 'parcial', devolucion: '' }], nota: 5, devolucion: '' }
    render(<Correcciones inicial={[{ ...ensayo(1), sugerencia } as unknown as EnsayoParaCorregir]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Todo logrado: Alumna' }))
    expect(radios('Logrado').map((r) => r.checked)).toEqual([true, true])
    expect(nota().value).toBe('5')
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

describe('L15-b · lo que falta para confirmar', () => {
  it('dice exactamente lo que falta, y aria-describedby está solo con el botón deshabilitado', () => {
    render(<Correcciones inicial={[ensayo(1)]} />)
    expect(confirmar().disabled).toBe(true)
    expect(descripcion()).toBe('Falta marcar 2 criterios. Falta la nota.')

    fireEvent.change(nota(), { target: { value: '7' } })
    expect(descripcion()).toBe('Falta marcar 2 criterios.')

    fireEvent.click(radios('Logrado')[0])
    expect(descripcion()).toBe('Falta marcar 1 criterio.')

    fireEvent.click(radios('Logrado')[1])
    expect(confirmar().disabled).toBe(false)
    expect(confirmar().hasAttribute('aria-describedby')).toBe(false)
    expect(screen.queryByText(/^Falta (marcar|la nota)/)).toBeNull()
  })

  it('tras «Todo logrado» no falta nada', () => {
    render(<Correcciones inicial={[ensayo(1)]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Todo logrado: Alumna' }))
    expect(confirmar().disabled).toBe(false)
    expect(confirmar().hasAttribute('aria-describedby')).toBe(false)
  })

  it('con la nota fuera de rango no dice «Falta la nota.»: el error está en el campo', () => {
    render(<Correcciones inicial={[ensayo(1)]} />)
    fireEvent.change(nota(), { target: { value: '15' } })
    expect(descripcion()).toBe('Falta marcar 2 criterios.')
    fireEvent.click(screen.getByRole('button', { name: 'Todo logrado: Alumna' }))
    expect(nota().value).toBe('15')
    expect(confirmar().disabled).toBe(true)
    expect(confirmar().hasAttribute('aria-describedby')).toBe(false)
    expect(screen.queryByText(/Falta la nota/)).toBeNull()
    expect(screen.getByText('La nota va de 0 a 10.')).toBeTruthy()
  })
})
