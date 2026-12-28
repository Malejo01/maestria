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

describe('L15-c · el navegador sigue abriendo en otra pestaña', () => {
  it.each([{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { button: 1 }])('con %o no se frena el enlace', (teclas) => {
    render(<AnclasDeCorrecciones largas={1} cortas={2} />)
    // `fireEvent` devuelve false si alguien llamó a preventDefault.
    expect(fireEvent.click(screen.getByRole('link', { name: '2 cortas' }), teclas)).toBe(true)
  })
  it('el clic común sí se maneja acá', () => {
    render(<AnclasDeCorrecciones largas={1} cortas={2} />)
    expect(fireEvent.click(screen.getByRole('link', { name: '2 cortas' }))).toBe(false)
  })
})

describe('L15-a · encabezado del filtro por alumno', () => {
  const enlace = () => screen.getByRole('link', { name: 'Ver todo' }).getAttribute('href')
  it('dice de quién es y saca el filtro', () => {
    render(<FiltroDeAlumno alumno="Ana" hayPendiente />)
    expect(screen.getByRole('heading', { name: 'Lo que falta corregir de Ana' })).toBeTruthy()
    expect(enlace()).toBe('/teacher/correcciones')
  })
  it('sin nada pendiente, el título lo dice', () => {
    render(<FiltroDeAlumno alumno="Ana" hayPendiente={false} />)
    expect(screen.getByRole('heading', { name: 'Ya está todo corregido de Ana' })).toBeTruthy()
    expect(screen.queryByText(/Lo que falta/)).toBeNull()
  })
  it('si no se pudo leer el nombre, es un error de lectura y no «no encontramos»', () => {
    render(<FiltroDeAlumno alumno={null} hayPendiente={false} falloDeLectura />)
    expect(screen.getByText('No pudimos cargar las respuestas de ese alumno.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
    expect(screen.queryByText(/No encontramos/)).toBeNull()
    expect(enlace()).toBe('/teacher/correcciones')
  })
  it('alumno que no es suyo: sin nombre y con salida', () => {
    render(<FiltroDeAlumno alumno={null} hayPendiente={false} />)
    expect(screen.getByRole('heading', { name: 'No encontramos a ese alumno entre los tuyos.' })).toBeTruthy()
    expect(enlace()).toBe('/teacher/correcciones')
  })
})
