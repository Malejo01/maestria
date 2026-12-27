// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))
import { Correcciones } from './correcciones'
import { ENSAYO } from '@/lib/textos'
import type { EnsayoParaCorregir } from '@/lib/correcciones-server'

const T = ENSAYO.correcciones
afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

const ensayo = (id: number, extra: Partial<EnsayoParaCorregir> = {}) =>
  ({ respuestaId: id, alumno: `Alumna ${id}`, grupoId: 1, tareaId: 1, grupo: '3° A', tarea: 'Límites', consigna: 'Explicá', respuesta: 'Texto', guia: null, rubrica: [{ criterio: 'Claridad' }], sugerencia: null, ...extra }) as unknown as EnsayoParaCorregir
const dos = [ensayo(1), ensayo(2, { grupoId: 2, grupo: '3° B' }), ensayo(3, { grupoId: 2, grupo: '3° B', tareaId: 2, tarea: 'Derivadas' })]
const tarjeta = (id: number) => document.querySelector<HTMLElement>(`[data-ensayo="${id}"]`)!
const oculta = (id: number) => Boolean(tarjeta(id).closest('[hidden]:not([id])'))

describe('EQD5.2 · elegir qué corregir', () => {
  it('con un solo grupo y una sola tarea no se ofrece', () => {
    render(<Correcciones inicial={[ensayo(1), ensayo(2)]} />)
    expect(screen.queryByRole('combobox')).toBeNull()
  })

  it('al elegir un grupo se ven las suyas, se dice cuántas quedan afuera y lo escrito no se pierde', () => {
    render(<Correcciones inicial={dos} />)
    const escrito = tarjeta(1).querySelector('textarea')!
    fireEvent.change(escrito, { target: { value: 'Muy bien' } })
    fireEvent.change(screen.getByRole('combobox', { name: T.filtro.grupo }), { target: { value: '2' } })
    expect([oculta(1), oculta(2), oculta(3)]).toEqual([true, false, false])
    expect(screen.getByText(T.filtro.afuera(1))).toBeTruthy()
    fireEvent.change(screen.getByRole('combobox', { name: T.filtro.tarea }), { target: { value: '2' } })
    expect([oculta(1), oculta(2), oculta(3)]).toEqual([true, true, false])
    expect(screen.getByText(T.filtro.afuera(2))).toBeTruthy()
    fireEvent.change(screen.getByRole('combobox', { name: T.filtro.grupo }), { target: { value: '' } })
    fireEvent.change(screen.getByRole('combobox', { name: T.filtro.tarea }), { target: { value: '' } })
    expect([oculta(1), oculta(2), oculta(3)]).toEqual([false, false, false])
    expect(tarjeta(1).querySelector('textarea')!.value).toBe('Muy bien')
  })
})

describe('EQD5.2 · la consigna larga', () => {
  it('viene plegada y se abre; la corta se ve entera', () => {
    const larga = 'Explicá con tus palabras. '.repeat(20)
    const { container } = render(<Correcciones inicial={[ensayo(1, { consigna: larga })]} />)
    const plegada = container.querySelector<HTMLDetailsElement>('header details')!
    expect(plegada.open).toBe(false)
    expect(plegada.querySelector('summary')!.textContent).toContain(T.verConsigna)
    cleanup()
    const corta = render(<Correcciones inicial={[ensayo(1)]} />)
    expect(corta.container.querySelector('header details')).toBeNull()
  })
})
