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

describe('CJ7b · la tarjeta sin pase', () => {
  const listo = { ...datos, practicoHoy: true, manana: { tipo: 'simulacro' as const } }
  it('sin pase: «Hoy: listo · Mañana: repasá lo flojo»; con pase, «Mañana: simulacro»', () => {
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={{ ...listo, sinPase: true }} />)
    expect(screen.getByText('Hoy: listo · Mañana: repasá lo flojo')).toBeTruthy()
    cleanup()
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={{ ...listo, sinPase: false }} />)
    expect(screen.getByText('Hoy: listo · Mañana: simulacro')).toBeTruthy()
  })
})

describe('CK7a · la tarjeta', () => {
  it('sin fecha de examen lo dice', () => {
    render(<TarjetaDeMateria materia={{ ...materia, fechaExamen: null }} ahora={AHORA} />)
    expect(screen.getByText(/Sin fecha de examen/)).toBeTruthy()
  })
  it('con el examen pasado y práctica de hoy, los botones van en un contenedor con separación', () => {
    render(<TarjetaDeMateria materia={{ ...materia, fechaExamen: '2026-12-19' }} ahora={AHORA} datos={datos} />)
    const contenedor = screen.getByRole('link', { name: 'Contar cómo me fue: Biología' }).parentElement!
    expect(contenedor.className).toContain('flex')
    expect(contenedor.className).toContain('flex-wrap')
    expect(contenedor.className).toContain('gap-2')
  })
})

describe('CJ2 · «Contar cómo me fue»', () => {
  it('con el examen pasado: botón secundario a #como-te-fue con el nombre de la materia', () => {
    render(<TarjetaDeMateria materia={{ ...materia, fechaExamen: '2026-12-19' }} ahora={AHORA} datos={datos} />)
    const enlace = screen.getByRole('link', { name: 'Contar cómo me fue: Biología' })
    expect(enlace.getAttribute('href')).toBe('/autodidacta/4#como-te-fue')
    expect(enlace.className).toContain('min-h-11')
    expect(enlace.className).toContain('border-borde-control')
  })
  it('no con examen futuro ni sin fecha', () => {
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} datos={datos} />)
    expect(screen.queryByRole('link', { name: /Contar cómo me fue/ })).toBeNull()
    cleanup()
    render(<TarjetaDeMateria materia={{ ...materia, fechaExamen: null }} ahora={AHORA} datos={datos} />)
    expect(screen.queryByRole('link', { name: /Contar cómo me fue/ })).toBeNull()
  })
})
