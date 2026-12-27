// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MisMaterias } from './mis-materias'
import { resumirMateria } from '@/lib/resumen-de-materias-server'

afterEach(cleanup)

const unidades = [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'Límites' }, { id: 't2', name: 'Derivadas' }, { id: 't3', name: 'Integrales' }] }]

describe('BX5 · MisMaterias', () => {
  it('una tarjeta con el estado por tema, los flojos y un solo salto', () => {
    const m = resumirMateria({ id: 7, nombre: 'Análisis', fechaExamen: null, unidades }, [
      { por_tema: [{ tema: 'Límites', correctas: 3, total: 3 }, { tema: 'Derivadas', correctas: 0, total: 3 }] },
    ])
    const { container } = render(<MisMaterias datos={{ materias: [m], hayMas: false }} />)
    expect(screen.getByText('1 de 3 temas en Bien')).toBeTruthy()
    expect(screen.getByText('1 tema a reforzar')).toBeTruthy()
    expect(screen.getByText('1 sin datos todavía')).toBeTruthy()
    expect(screen.getAllByText('Derivadas').length).toBeGreaterThan(0)
    const enlaces = screen.getAllByRole('link')
    expect(enlaces).toHaveLength(1)
    expect(enlaces[0].getAttribute('href')).toBe('/autodidacta/7')
    expect(container.textContent).not.toMatch(/Desaprobado|\/10|%/)
  })
  it('EQD1.1 · en los temas por unidad también dice «A reforzar», no «Flojo»', () => {
    const m = resumirMateria({ id: 7, nombre: 'Análisis', fechaExamen: null, unidades }, [{ por_tema: [{ tema: 'Derivadas', correctas: 0, total: 3 }] }])
    const { container } = render(<MisMaterias datos={{ materias: [m], hayMas: false }} />)
    expect(container.querySelector('[data-tema="Derivadas"]')?.textContent).toContain('A reforzar')
    expect(container.textContent).not.toMatch(/Flojo/)
  })
  it('E13 · con dos o más temas flojos, en plural', () => {
    const m = resumirMateria({ id: 7, nombre: 'Análisis', fechaExamen: null, unidades }, [
      { por_tema: [{ tema: 'Límites', correctas: 0, total: 3 }, { tema: 'Derivadas', correctas: 0, total: 3 }] },
    ])
    render(<MisMaterias datos={{ materias: [m], hayMas: false }} />)
    expect(screen.getByText('2 temas a reforzar')).toBeTruthy()
  })
  it('una materia sin resultados dice que todavía no practicó, no «0 de 3»', () => {
    const m = resumirMateria({ id: 1, nombre: 'Álgebra', fechaExamen: null, unidades }, [])
    render(<MisMaterias datos={{ materias: [m], hayMas: false }} />)
    expect(screen.getByText(/Todavía no practicaste/)).toBeTruthy()
    expect(screen.queryByText(/0 de 3/)).toBeNull()
  })
  it('sin materias, el estado vacío con el camino a armar una', () => {
    render(<MisMaterias datos={{ materias: [], hayMas: false }} />)
    expect(screen.getByRole('link', { name: 'Preparar un examen' }).getAttribute('href')).toBe('/autodidacta')
  })
  it('avisa si hay más materias que las mostradas', () => {
    render(<MisMaterias datos={{ materias: [], hayMas: true }} />)
    expect(screen.getByText(/Mostramos solo las materias/)).toBeTruthy()
  })
})

describe('L6 · MisMaterias: muchas materias, fecha y tarjeta sin datos', () => {
  const crear = (n: number) =>
    Array.from({ length: n }, (_, i) => resumirMateria({ id: i + 1, nombre: `Materia ${i + 1}`, fechaExamen: null, unidades }, []))
  it('con 7 muestra 6 y «Ver la otra»; al tocar, las 7', () => {
    render(<MisMaterias datos={{ materias: crear(7), hayMas: false }} />)
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(6)
    fireEvent.click(screen.getByRole('button', { name: 'Ver la otra' }))
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(7)
    expect(screen.queryByRole('button', { name: /Ver la/ })).toBeNull()
  })
  it('con 9 dice «Ver las otras 3»; con 6 no hay botón', () => {
    const { unmount } = render(<MisMaterias datos={{ materias: crear(9), hayMas: false }} />)
    expect(screen.getByRole('button', { name: 'Ver las otras 3' })).toBeTruthy()
    unmount()
    render(<MisMaterias datos={{ materias: crear(6), hayMas: false }} />)
    expect(screen.queryByRole('button')).toBeNull()
  })
  it('la fecha completa con la cuenta', () => {
    const f = new Date(Date.now() + 86_400_000 * 3).toISOString().slice(0, 10)
    const m = resumirMateria({ id: 1, nombre: 'A', fechaExamen: f, unidades }, [])
    render(<MisMaterias datos={{ materias: [m], hayMas: false }} />)
    expect(screen.getByText(/^Examen el .*\/.* · faltan \d+ días$/)).toBeTruthy()
  })
  it('sin ningún dato, el único botón es «Empezar a practicar» y es un link a la materia', () => {
    render(<MisMaterias datos={{ materias: crear(1), hayMas: false }} />)
    const l = screen.getByRole('link', { name: /Empezar a practicar/ })
    expect(l.getAttribute('href')).toBe('/autodidacta/1')
    expect(screen.queryByText('Abrir la materia')).toBeNull()
  })
  it('con algún dato queda «Abrir la materia»', () => {
    const m = resumirMateria({ id: 2, nombre: 'B', fechaExamen: null, unidades }, [{ por_tema: [{ tema: 'Límites', correctas: 3, total: 3 }] }])
    render(<MisMaterias datos={{ materias: [m], hayMas: false }} />)
    expect(screen.getByRole('link', { name: /Abrir la materia/ })).toBeTruthy()
  })
})
