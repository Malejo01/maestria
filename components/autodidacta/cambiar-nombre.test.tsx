// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CambiarNombre } from './cambiar-nombre'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('LS24 · CambiarNombre', () => {
  it('muestra el botón y, al abrirlo, el campo con el nombre actual, Guardar y Cancelar', () => {
    render(<CambiarNombre id={7} nombre="didactica de la matematica" alCambiar={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar el nombre' }))
    expect((screen.getByLabelText('Nombre de la materia') as HTMLInputElement).value).toBe('didactica de la matematica')
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy()
  })

  it('guarda, avisa en role="status" y llama a alCambiar', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ nombre: 'Didáctica de la matemática' }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    const alCambiar = vi.fn()
    render(<CambiarNombre id={7} nombre="didactica" alCambiar={alCambiar} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar el nombre' }))
    fireEvent.change(screen.getByLabelText('Nombre de la materia'), { target: { value: 'Didáctica de la matemática' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Listo, cambiamos el nombre.'))
    expect(alCambiar).toHaveBeenCalledWith('Didáctica de la matemática')
  })
})
