// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AccionesDeFila } from './acciones-de-fila'

afterEach(cleanup)

const props = { nombre: 'Carla Gómez', userId: 'u 1', tareaId: 7, materiaId: 4 }

async function abrir(entrego: boolean) {
  const usuario = userEvent.setup()
  render(<AccionesDeFila {...props} entrego={entrego} />)
  await usuario.click(screen.getByRole('button', { name: 'Más acciones para Carla Gómez' }))
  return usuario
}

describe('AccionesDeFila · CI4', () => {
  it('con entrega: las tres acciones con sus destinos exactos', async () => {
    await abrir(true)
    expect(screen.getByRole('menuitem', { name: 'Ver sus respuestas' }).getAttribute('href')).toBe('/teacher/correcciones?alumno=u%201&tarea=7')
    expect(screen.getByRole('menuitem', { name: 'Ver su ficha' }).getAttribute('href')).toBe('/teacher/alumnos/u%201')
    expect(screen.getByRole('menuitem', { name: 'Armarle una tarea' }).getAttribute('href')).toBe('/teacher?seccion=tareas&armar=1&materia=4&alumno=u%201')
  })

  it('sin intentos no ofrece «Ver sus respuestas»', async () => {
    await abrir(false)
    expect(screen.queryByRole('menuitem', { name: 'Ver sus respuestas' })).toBeNull()
    expect(screen.getAllByRole('menuitem')).toHaveLength(2)
  })

  it('teclado: Esc cierra y el foco vuelve al botón; no se imprime', async () => {
    const usuario = await abrir(true)
    expect(screen.getAllByRole('menuitem').length).toBeGreaterThan(0)
    await usuario.keyboard('{Escape}')
    expect(screen.queryByRole('menuitem')).toBeNull()
    const boton = screen.getByRole('button', { name: 'Más acciones para Carla Gómez' })
    expect(document.activeElement).toBe(boton)
    expect(boton.closest('[data-acciones-de-fila]')?.className).toContain('print:hidden')
  })

  it('CI6c · a 390 sale del flujo del texto (absolute, arriba a la derecha) y desde sm vuelve a su lugar; conserva los 44 px', () => {
    render(<AccionesDeFila {...props} entrego />)
    const boton = screen.getByRole('button', { name: 'Más acciones para Carla Gómez' })
    const clases = boton.closest('[data-acciones-de-fila]')?.className ?? ''
    expect(clases).toContain('absolute')
    expect(clases).toContain('right-1')
    expect(clases).toContain('top-1')
    expect(clases).toContain('sm:static')
    expect(clases).toContain('sm:ml-auto')
    expect(boton.className).toContain('size-11')
  })
})
