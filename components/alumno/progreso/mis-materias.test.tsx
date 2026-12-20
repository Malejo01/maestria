// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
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
    expect(screen.getByText('1 para reforzar')).toBeTruthy()
    expect(screen.getByText('1 sin datos todavía')).toBeTruthy()
    expect(screen.getAllByText('Derivadas').length).toBeGreaterThan(0)
    const enlaces = screen.getAllByRole('link')
    expect(enlaces).toHaveLength(1)
    expect(enlaces[0].getAttribute('href')).toBe('/autodidacta/7')
    expect(container.textContent).not.toMatch(/Desaprobado|\/10|%/)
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
