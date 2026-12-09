// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ProgresoPorUnidad, TemasAReforzar } from './progreso-por-unidad'

afterEach(cleanup)

const unidades = [
  { id: 'u1', name: 'Unidad 1', topics: [{ name: 'Fracciones' }, { name: 'Decimales' }] },
  { id: 'u2', name: 'Unidad 2', topics: [{ name: 'Geometría' }] },
]
const estados = [
  { tema: 'Fracciones', estado: 'reforzar' as const, correctas: 0, total: 2 },
  { tema: 'Decimales', estado: 'sabido' as const, correctas: 3, total: 3 },
  { tema: 'Geometría', estado: 'sin_datos' as const, correctas: 0, total: 1 },
]

describe('BI2 · ProgresoPorUnidad', () => {
  it('agrupa por unidad con resumen, rótulos sin nota y cuántas faltan', () => {
    render(<ProgresoPorUnidad unidades={unidades} estados={estados} cambios={null} />)
    expect(screen.getByText('Unidad 1')).toBeTruthy()
    expect(screen.getByText('1 de 2 temas en Bien')).toBeTruthy()
    expect(screen.getByText('Flojo')).toBeTruthy()
    expect(screen.getByText('Bien')).toBeTruthy()
    expect(screen.getByText('Sin datos')).toBeTruthy()
    expect(screen.getByText('Te falta 1 respuesta para saber cómo vas')).toBeTruthy()
    expect(screen.queryByText(/%/)).toBeNull()
    expect(screen.queryByText(/Qué cambió/)).toBeNull()
  })
  it('muestra qué cambió, o que sigue igual', () => {
    render(<ProgresoPorUnidad unidades={unidades} estados={estados} cambios={[{ tema: 'Fracciones', de: 'flojo', a: 'regular', mejoro: true }]} />)
    expect(screen.getByText('Fracciones pasó de Flojo a Regular')).toBeTruthy()
    cleanup()
    render(<ProgresoPorUnidad unidades={unidades} estados={estados} cambios={[]} />)
    expect(screen.getByText(/siguen igual/)).toBeTruthy()
    cleanup()
    render(<ProgresoPorUnidad unidades={unidades} estados={estados} cambios={[{ tema: 'Decimales', de: 'bien', a: 'regular', mejoro: false }, { tema: 'Geometría', de: 'sin_datos', a: 'flojo', mejoro: false }]} />)
    expect(screen.getByText('Decimales bajó de Bien a Regular. Con otra práctica lo recuperás.')).toBeTruthy()
    expect(screen.getByText('Ya sabemos cómo vas en Geometría: Flojo')).toBeTruthy()
  })
  it('la región de aviso está siempre montada, vacía sin cambios', () => {
    render(<ProgresoPorUnidad unidades={unidades} estados={estados} cambios={null} />)
    const r = screen.getByRole('status')
    expect(r.textContent).toBe('')
  })
})

describe('BI2 · «Practicar este tema»', () => {
  it('cada tema a reforzar tiene su botón y practica ese tema', () => {
    const onPracticar = vi.fn()
    render(<TemasAReforzar temas={['Fracciones', 'Decimales']} puedePracticar ocupado={false} onPracticar={onPracticar} />)
    const botones = screen.getAllByRole('button', { name: /Practicar este tema/ })
    expect(botones).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Practicar este tema: Decimales' }))
    expect(onPracticar).toHaveBeenCalledWith('Decimales')
  })
  it('sin práctica gratis o armando, se deshabilita', () => {
    render(<TemasAReforzar temas={['Fracciones']} puedePracticar={false} ocupado={false} onPracticar={() => {}} />)
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true)
    cleanup()
    render(<TemasAReforzar temas={['Fracciones']} puedePracticar ocupado onPracticar={() => {}} />)
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true)
  })
})
