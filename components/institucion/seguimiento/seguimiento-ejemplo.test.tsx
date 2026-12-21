// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { SeguimientoEjemplo } from './seguimiento-ejemplo'
import { generarSeguimiento, MATERIAS_FICTICIAS, ordenarAlumnos } from '@/lib/seguimiento-ejemplo'

afterEach(cleanup)
const materias = generarSeguimiento('demo', MATERIAS_FICTICIAS)

function abrirCurso() {
  fireEvent.click(screen.getAllByRole('button').find((b) => b.textContent?.startsWith(materias[0].nombre))!)
  fireEvent.click(screen.getAllByRole('button').find((b) => b.textContent?.startsWith(materias[0].cursos[0].nombre))!)
}

describe('BV6 · SeguimientoEjemplo', () => {
  it('arranca con una tarjeta por materia', () => {
    render(<SeguimientoEjemplo materias={materias} />)
    expect(screen.getAllByRole('listitem').length).toBeGreaterThanOrEqual(3)
    expect(screen.getAllByText('2 cursos · 16 alumnos').length).toBe(3)
  })

  it('materia → curso: resumen de temas flojos y tabla con los 8 alumnos', () => {
    const { container } = render(<SeguimientoEjemplo materias={materias} />)
    abrirCurso()
    expect(container.querySelector('[data-temas-flojos]')?.textContent).toContain('Temas más flojos del curso:')
    expect(container.querySelectorAll('tbody tr')).toHaveLength(8)
    expect(container.querySelector('tbody tr')?.textContent).toMatch(/\d+ bien.*\d+ regular.*\d+ flojo/)
  })

  it('ordena por nombre al tocar la columna y marca aria-sort', () => {
    const { container } = render(<SeguimientoEjemplo materias={materias} />)
    abrirCurso()
    fireEvent.click(screen.getByRole('button', { name: 'Ordenar por Alumno' }))
    const nombres = [...container.querySelectorAll('tbody th')].map((n) => n.textContent ?? '')
    expect(nombres).toEqual([...nombres].sort((a, b) => a.localeCompare(b, 'es')))
    expect(container.querySelector('th[aria-sort="ascending"]')).not.toBeNull()
  })

  it('la ficha abre con foco, dice qué repasar y se cierra con Escape devolviendo el foco', () => {
    render(<SeguimientoEjemplo materias={materias} />)
    abrirCurso()
    const alumno = materias[0].cursos[0].alumnos[0]
    fireEvent.click(screen.getByRole('button', { name: `Ver la ficha de ${alumno.nombre}` }))
    const ficha = screen.getByLabelText(`Ficha de ${alumno.nombre}`)
    expect(document.activeElement).toBe(within(ficha).getByRole('button', { name: 'Cerrar la ficha' }))
    expect(ficha.textContent).toContain(alumno.repasar ? `Conviene repasar: ${alumno.repasar}` : 'Va bien en todos los temas.')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByLabelText(`Ficha de ${alumno.nombre}`)).toBeNull()
    expect((document.activeElement as HTMLElement).getAttribute('data-alumno')).toBe(alumno.id)
  })

  it('las migas llevan de vuelta a las materias', () => {
    render(<SeguimientoEjemplo materias={materias} />)
    abrirCurso()
    fireEvent.click(screen.getByRole('button', { name: 'Seguimiento' }))
    expect(screen.getByRole('heading', { name: 'Materias' })).toBeTruthy()
  })
})

describe('BV6b · la ficha como diálogo modal', () => {
  // jsdom no calcula cajas: se simula que lo conectado se dibuja (useFocoDentro mira getClientRects).
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
  })
  afterEach(() => vi.restoreAllMocks())

  const abrirFicha = () => {
    render(<SeguimientoEjemplo materias={materias} />)
    fireEvent.click(screen.getAllByRole('button').find((b) => b.textContent?.startsWith(materias[0].nombre))!)
    fireEvent.click(screen.getAllByRole('button').find((b) => b.textContent?.startsWith(materias[0].cursos[0].nombre))!)
    const alumno = materias[0].cursos[0].alumnos[0]
    fireEvent.click(screen.getByRole('button', { name: `Ver la ficha de ${alumno.nombre}` }))
    return alumno
  }

  it('es un diálogo modal y cierra al tocar el velo', () => {
    const alumno = abrirFicha()
    const dialogo = screen.getByRole('dialog', { name: `Ficha de ${alumno.nombre}` })
    expect(dialogo.getAttribute('aria-modal')).toBe('true')
    fireEvent.click(document.querySelector('[data-velo]')!)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('el foco queda atrapado: Tab desde el último vuelve al primero', () => {
    abrirFicha()
    const dialogo = screen.getByRole('dialog')
    const cerrar = within(dialogo).getByRole('button', { name: 'Cerrar la ficha' })
    cerrar.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(cerrar)
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(cerrar)
  })

  it('la nota de orden y la columna «Prácticas» se ven en el curso', () => {
    abrirFicha()
    expect(screen.getByText('Primero, quienes más necesitan ayuda. Tocá una columna para ordenar.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ordenar por Prácticas' })).toBeTruthy()
  })
})

describe('BV10 · menos alto arriba de la tabla', () => {
  it('la nota del orden comparte franja con las migas', () => {
    render(<SeguimientoEjemplo materias={materias} />)
    fireEvent.click(screen.getAllByRole('button').find((b) => b.textContent?.startsWith(materias[0].nombre))!)
    fireEvent.click(screen.getAllByRole('button').find((b) => b.textContent?.startsWith(materias[0].cursos[0].nombre))!)
    const nota = document.querySelector('[data-nota-orden]')!
    const migas = screen.getByRole('navigation')
    expect(nota.parentElement).toBe(migas.parentElement)
    expect(screen.getAllByRole('table')).toHaveLength(1)
  })
})

describe('CQ4 · D6: el ejemplo de la demo abre por «necesita más ayuda»', () => {
  it('al montar, las filas siguen ordenarAlumnos(…, «ayuda», «desc») y la primera es la de más flojos', () => {
    const { container } = render(<SeguimientoEjemplo materias={materias} />)
    abrirCurso()
    const curso = materias[0].cursos[0]
    const esperado = ordenarAlumnos(curso.alumnos, 'ayuda', 'desc')
    const nombres = [...container.querySelectorAll('tbody th')].map((n) => n.textContent ?? '')
    expect(nombres).toHaveLength(curso.alumnos.length)
    expect(nombres).toEqual(esperado.map((a) => a.nombre))
    const masFlojos = Math.max(...curso.alumnos.map((a) => a.flojos))
    expect(esperado[0].flojos).toBe(masFlojos)
    expect(nombres[0]).toBe(esperado[0].nombre)
    // Que el orden por ayuda no sea el alfabético: si lo fuera, el test no distinguiría nada.
    expect(nombres).not.toEqual([...nombres].sort((a, b) => a.localeCompare(b, 'es')))
    expect(screen.getByText(/Primero, quienes más necesitan ayuda\./)).toBeTruthy()
  })
})
