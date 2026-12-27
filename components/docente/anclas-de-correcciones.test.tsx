// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AnclasDeCorrecciones } from './anclas-de-correcciones'
import { FiltroDeAlumno } from './filtro-de-revision'

afterEach(cleanup)

describe('L15-c · anclas', () => {
  it('cada una lleva a su sección y deja el foco en el título', () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    render(
      <>
        <AnclasDeCorrecciones largas={1} cortas={13} />
        <section id="largas"><h2 id="largas-titulo" tabIndex={-1}>L</h2></section>
        <section id="cortas"><h2 id="cortas-titulo" tabIndex={-1}>C</h2></section>
      </>,
    )
    fireEvent.click(screen.getByRole('link', { name: '13 cortas' }))
    expect(document.activeElement?.id).toBe('cortas-titulo')
    fireEvent.click(screen.getByRole('link', { name: '1 larga' }))
    expect(document.activeElement?.id).toBe('largas-titulo')
    expect(scroll).toHaveBeenCalledTimes(2)
  })
})

describe('L15-a · encabezado del filtro por alumno', () => {
  const enlace = () => screen.getByRole('link', { name: 'Ver todo' }).getAttribute('href')
  it('dice de quién es y saca el filtro', () => {
    render(<FiltroDeAlumno alumno="Ana" hayAlgo />)
    expect(screen.getByRole('heading', { name: 'Lo que falta corregir de Ana' })).toBeTruthy()
    expect(screen.queryByText(/No hay nada/)).toBeNull()
    expect(enlace()).toBe('/teacher/correcciones')
  })
  it('sin nada, lo dice', () => {
    render(<FiltroDeAlumno alumno="Ana" hayAlgo={false} />)
    expect(screen.getByText('No hay nada para corregir de Ana.')).toBeTruthy()
  })
  it('alumno que no es suyo: sin nombre y con salida', () => {
    render(<FiltroDeAlumno alumno={null} hayAlgo={false} />)
    expect(screen.getByRole('heading', { name: 'No encontramos a ese alumno entre los tuyos.' })).toBeTruthy()
    expect(enlace()).toBe('/teacher/correcciones')
  })
})
