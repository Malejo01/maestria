// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SepararTema } from './separar-tema'
import { SEPARAR_EN_TEMAS as T } from '@/lib/textos'

const pedirJson = vi.fn()
vi.mock('@/lib/pedir-json', () => ({ pedirJson: (...a: unknown[]) => pedirJson(...a) }))

/** LS452 · Enter en un tema separado guarda, igual que el botón; «Quitar» y «Cancelar» no mandan nada. */
afterEach(() => {
  cleanup()
  pedirJson.mockReset()
})

async function abrir() {
  pedirJson.mockResolvedValueOnce({ data: { pedazos: ['Uno', 'Dos'], viaIA: false } })
  const alGuardar = vi.fn()
  render(<SepararTema programId={1} unidadId="u1" tema={{ id: 't1', name: 'Uno y dos' }} onGuardado={alGuardar} />)
  const usuario = userEvent.setup()
  await usuario.click(screen.getByRole('button', { name: new RegExp(T.botonEtiqueta('Uno y dos').slice(0, 8)) }))
  await screen.findByLabelText(T.temaN(1))
  return { usuario, alGuardar }
}

describe('SepararTema · Enter y botones', () => {
  it('Enter en un tema guarda', async () => {
    const { usuario, alGuardar } = await abrir()
    pedirJson.mockResolvedValueOnce({ data: { units: [] } })
    await usuario.click(screen.getByLabelText(T.temaN(1)))
    await usuario.keyboard('{Enter}')
    await waitFor(() => expect(alGuardar).toHaveBeenCalledTimes(1))
    expect(JSON.parse(pedirJson.mock.calls[1][1].body).accion).toBe('aplicar')
  })

  it('«Quitar» un tema no manda el formulario', async () => {
    const { usuario, alGuardar } = await abrir()
    await usuario.click(screen.getByRole('button', { name: T.quitar('Uno') }))
    expect(pedirJson).toHaveBeenCalledTimes(1)
    expect(alGuardar).not.toHaveBeenCalled()
  })

  it('con menos de dos temas, Enter no guarda', async () => {
    const { usuario, alGuardar } = await abrir()
    await usuario.click(screen.getByRole('button', { name: T.quitar('Uno') }))
    await usuario.click(screen.getByLabelText(T.temaN(1)))
    await usuario.keyboard('{Enter}')
    expect(pedirJson).toHaveBeenCalledTimes(1)
    expect(alGuardar).not.toHaveBeenCalled()
  })
})
