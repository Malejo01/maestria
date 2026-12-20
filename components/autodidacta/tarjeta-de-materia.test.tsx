// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { TarjetaDeMateria } from './tarjeta-de-materia'

const AHORA = new Date('2026-12-20T15:00:00Z')
const materia = { id: 4, nombre: 'Biología', fechaExamen: '2027-01-09', temas: 2 }
const datos = { temasTotal: 2, bien: 0, hayResultados: true, practicados: 1, hoy: { temas: ['A'], simulacro: false }, ultimaPractica: AHORA.toISOString() }

afterEach(cleanup)

describe('CI2 · la tarjeta de la lista', () => {
  it('con la práctica de hoy: «Hoy: listo · Mañana: B» y sin «Practicar hoy»', () => {
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={{ ...datos, practicoHoy: true, manana: { tipo: 'temas', temas: ['B'] } }} />)
    expect(screen.getByText('Hoy: listo · Mañana: B')).toBeTruthy()
    expect(screen.queryByText('Practicar hoy')).toBeNull()
  })
  it('sin la práctica de hoy: «Hoy: A» y «Practicar hoy», como siempre', () => {
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={datos} />)
    expect(screen.getByText('Hoy: A')).toBeTruthy()
    expect(screen.getByText('Practicar hoy')).toBeTruthy()
  })
})
