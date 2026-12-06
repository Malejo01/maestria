// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CalendarioDeExamenes } from './calendario-de-examenes'

const manana = () => new Date(Date.now() + 2 * 86_400_000 - 3 * 3_600_000).toISOString().slice(0, 10)

beforeEach(() => {
  vi.stubGlobal('fetch', async (url: string) => {
    const cuerpo = url.includes('/plan')
      ? { plan: { modalidad: 'particular' }, renovar: null }
      : {
          alumnos: [
            {
              clave: 'a',
              nombre: 'Ana Gómez',
              chips: [{ tema: 'Límites', estado: 'flojo' }],
              examenes: [{ preparacion: { fecha: manana() }, materiaId: 7, materia: 'Análisis I' }],
            },
          ],
        }
    return new Response(JSON.stringify(cuerpo), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('CalendarioDeExamenes', () => {
  it('lista por alumno con los días que faltan y el camino a armar la tarea', async () => {
    render(<CalendarioDeExamenes />)
    await screen.findByText('Ana Gómez')
    expect(screen.getByText(/Faltan 2 días/)).toBeTruthy()
    expect(screen.getByText('Flojea: Límites')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Mandar práctica de lo que flojea' }).getAttribute('href')).toBe(
      '/teacher?seccion=tareas&armar=1&materia=7&temas=L%C3%ADmites',
    )
  })

  it('AP5: «Volver» se llama como la barra y el botón de práctica lleva los temas flojos', async () => {
    render(<CalendarioDeExamenes />)
    await screen.findByText('Ana Gómez')
    expect(screen.getByRole('link', { name: 'Volver a Alumnos' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Mandar práctica de lo que flojea' }).className).toContain('min-h-11')
  })

  it('la vista de mes es una grilla con encabezados y se navega por meses', async () => {
    render(<CalendarioDeExamenes />)
    await screen.findByText('Ana Gómez')
    await userEvent.click(screen.getByRole('button', { name: 'Mes' }))
    expect(screen.getByRole('grid')).toBeTruthy()
    expect(screen.getAllByRole('columnheader')).toHaveLength(7)
    const titulo = screen.getByRole('heading', { level: 2 }).textContent
    await userEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }))
    await waitFor(() => expect(screen.getByRole('heading', { level: 2 }).textContent).not.toBe(titulo))
  })
})
