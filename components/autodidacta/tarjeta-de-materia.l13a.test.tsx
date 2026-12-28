// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { TarjetaDeMateria } from './tarjeta-de-materia'
import { AUTODIDACTA_SIN_FECHA as T } from '@/lib/textos'

const AHORA = new Date('2026-12-26T15:00:00Z')
const materia = { id: 4, nombre: 'Biología', fechaExamen: null, temas: 2 }

afterEach(cleanup)

describe('L13.1-a · la tarjeta sin fecha', () => {
  it('lleva a poner la fecha, con el nombre de la materia y 44 px', () => {
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} esAlumno />)
    const enlace = screen.getByRole('link', { name: `${T.enLaLista}: Biología` })
    expect(enlace.getAttribute('href')).toBe('/autodidacta/4#fecha-del-examen')
    expect(enlace.textContent).toBe(T.enLaLista)
    expect(enlace.className).toContain('min-h-11')
  })

  it('quien no es alumno (el docente en vista previa) no la ve: allá no hay tarjeta a donde ir', () => {
    render(<TarjetaDeMateria materia={materia} ahora={AHORA} />)
    expect(screen.queryByRole('link', { name: new RegExp(T.enLaLista) })).toBeNull()
  })

  it('con fecha (futura o pasada) no está', () => {
    for (const fechaExamen of ['2027-02-12', '2026-12-01']) {
      render(<TarjetaDeMateria materia={{ ...materia, fechaExamen }} ahora={AHORA} esAlumno />)
      expect(screen.queryByRole('link', { name: new RegExp(T.enLaLista) })).toBeNull()
      cleanup()
    }
  })
})
