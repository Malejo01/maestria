// @vitest-environment jsdom
/** L69-6 · «Ver más» en el banco: solo si el servidor dice que hay preguntas más viejas. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const pedirJson = vi.hoisted(() => vi.fn())
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))

import { ListaDelBanco } from './banco-de-preguntas'
import { BANCO } from '@/lib/textos'

const respuesta = (hayMas: boolean) => ({ data: { preguntas: [], total: 0, hayMas, facetas: { materias: [], unidades: [], temas: [], tipos: [] } } })

afterEach(() => {
  cleanup()
  pedirJson.mockReset()
})

describe('ListaDelBanco · Ver más', () => {
  it('pide de nuevo con un tope mayor', async () => {
    pedirJson.mockResolvedValue(respuesta(true))
    render(<ListaDelBanco />)
    fireEvent.click(await screen.findByRole('button', { name: BANCO.verMas }))
    await waitFor(() => expect(pedirJson.mock.calls.at(-1)?.[0]).toContain('leer=600'))
    expect(screen.getByText(BANCO.soloLasNuevas)).toBeTruthy()
  })

  it('si están todas, no hay botón', async () => {
    pedirJson.mockResolvedValue(respuesta(false))
    render(<ListaDelBanco />)
    await waitFor(() => expect(pedirJson).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByText(BANCO.cargando)).toBeNull())
    expect(screen.queryByRole('button', { name: BANCO.verMas })).toBeNull()
  })
})
