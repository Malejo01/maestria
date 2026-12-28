// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import NoEstaElAlumno from '@/app/(app)/teacher/alumnos/[userId]/not-found'
import NoEstaLaTarea from '@/app/(app)/teacher/tareas/[id]/not-found'
import NoEstaLaTareaParaImprimir from '@/app/(focus)/teacher/tareas/[id]/not-found'
import { PaginaNoEncontrada } from './pagina-no-encontrada'
import { NO_ENCONTRADA } from '@/lib/textos'

/** L44 · C569: un alumno quitado o una tarea borrada no son un «enlace mal escrito». */
afterEach(cleanup)

describe('las 404 propias de la docente', () => {
  it.each([
    ['alumno', NoEstaElAlumno, 'Ese alumno ya no está entre los tuyos.', 'Ver mis alumnos', '/teacher?seccion=alumnos'],
    ['tarea', NoEstaLaTarea, 'Esa tarea ya no está.', 'Ver mis tareas', '/teacher?seccion=tareas'],
    ['tarea para imprimir', NoEstaLaTareaParaImprimir, 'Esa tarea ya no está.', 'Ver mis tareas', '/teacher?seccion=tareas'],
  ])('%s', (_, Pagina, titulo, boton, destino) => {
    render(<Pagina />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(titulo)
    expect(screen.getByRole('link', { name: boton }).getAttribute('href')).toBe(destino)
    expect(screen.queryByText(NO_ENCONTRADA.detalle)).toBeNull()
  })

  it('la 404 de siempre no cambia', () => {
    render(<PaginaNoEncontrada inicio="/" />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(NO_ENCONTRADA.titulo)
    expect(screen.getByText(NO_ENCONTRADA.detalle)).toBeTruthy()
  })
})
