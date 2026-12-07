// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Migas } from './migas'
import { migasDeLaFicha } from '@/lib/migas'

afterEach(cleanup)

describe('Migas (AG2)', () => {
  it('los padres son links y la pantalla actual es el último, sin link', () => {
    render(<Migas migas={migasDeLaFicha({ nombre: 'Ana Pérez', volver: '/teacher/grupos/4', grupo: '3° A' })} />)
    expect(screen.getByRole('link', { name: 'Cursos' }).getAttribute('href')).toBe('/teacher?seccion=alumnos&vista=grupos')
    expect(screen.getByRole('link', { name: '3° A' }).getAttribute('href')).toBe('/teacher/grupos/4')
    expect(screen.queryByRole('link', { name: 'Ana Pérez' })).toBeNull()
    expect(screen.getByText('Ana Pérez').getAttribute('aria-current')).toBe('page')
  })

  it('sin origen: Alumnos > Nombre', () => {
    render(<Migas migas={migasDeLaFicha({ nombre: 'Luis' })} />)
    expect(screen.getByRole('link', { name: 'Alumnos' }).getAttribute('href')).toBe('/teacher?seccion=alumnos&vista=alumnos')
  })
})
