// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const pedirJson = vi.fn()
vi.mock('@/lib/pedir-json', () => ({ pedirJson: (...a: unknown[]) => pedirJson(...a) }))
const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

import { ArmarConTemas } from './armar-con-temas'

beforeEach(() => {
  pedirJson.mockReset()
  push.mockReset()
})
afterEach(cleanup)

const montar = () => render(<ArmarConTemas cursoId={4} curso="Análisis I" temas={['Límites', 'Series']} />)
const boton = () => screen.getByRole('button')

describe('ArmarConTemas', () => {
  it('el nombre accesible empieza con el texto visible y nombra el curso; 44 px', () => {
    montar()
    expect(boton().textContent).toBe('Armar una tarea con estos temas')
    expect(boton().getAttribute('aria-label')).toBe('Armar una tarea con estos temas: Análisis I')
    expect(boton().className).toContain('min-h-11')
  })

  it('L28: debajo del botón dice que no les llega sola, y el botón lo describe', () => {
    montar()
    const nota = screen.getByText('No les llega sola a las alumnas del curso.')
    expect(boton().compareDocumentPosition(nota) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(boton().getAttribute('aria-describedby')?.split(' ')).toContain(nota.id)
  })

  it('pide la materia del curso y va a Armar con los temas; un segundo clic no vuelve a pedir', async () => {
    pedirJson.mockResolvedValue({ data: { materiaId: 9 } })
    montar()
    await userEvent.click(boton())
    await userEvent.click(boton())
    expect(pedirJson).toHaveBeenCalledTimes(1)
    expect(pedirJson).toHaveBeenCalledWith('/api/teacher/institucion/cursos/4/materia', { method: 'POST' })
    expect(push).toHaveBeenCalledWith('/teacher?seccion=tareas&armar=1&materia=9&temas=L%C3%ADmites&temas=Series')
    expect(boton().getAttribute('aria-disabled')).toBe('true')
    expect(boton().textContent).toBe('Armar una tarea con estos temas')
    expect(screen.getByRole('status').textContent).toBe('Preparando la materia…')
  })

  it('mientras prepara, el nombre no cambia, lo anuncia el `status` y no responde al hover', async () => {
    pedirJson.mockReturnValue(new Promise(() => {}))
    montar()
    await userEvent.click(boton())
    expect(boton().getAttribute('aria-label')).toBe('Armar una tarea con estos temas: Análisis I')
    expect(screen.getByRole('status').textContent).toBe('Preparando la materia…')
    for (const clase of ['aria-disabled:cursor-default', 'aria-disabled:hover:border-borde', 'aria-disabled:hover:text-texto-suave', 'aria-disabled:hover:bg-superficie-base']) expect(boton().className).toContain(clase)
  })

  it('si se desmonta mientras prepara, no navega cuando llega la respuesta', async () => {
    let responder: (r: unknown) => void = () => {}
    pedirJson.mockReturnValue(new Promise((ok) => { responder = ok }))
    const { unmount } = montar()
    await userEvent.click(boton())
    unmount()
    await act(async () => responder({ data: { materiaId: 9 } }))
    expect(push).not.toHaveBeenCalled()
  })

  it('si falla lo dice, no navega, deja el foco en el botón y se puede reintentar', async () => {
    pedirJson.mockResolvedValueOnce({ error: 'x' }).mockResolvedValueOnce({ data: { materiaId: 9 } })
    montar()
    await userEvent.click(boton())
    expect(screen.getByRole('alert').textContent).toBe('No pudimos preparar la materia. Probá de nuevo.')
    expect(push).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(boton())
    await userEvent.click(boton())
    expect(push).toHaveBeenCalledTimes(1)
  })
})
