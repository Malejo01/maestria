// @vitest-environment jsdom
/** K20-2 · El botón «Cargar a mano». */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PROGRAMAS_ADMIN as T } from '@/lib/textos'

const m = vi.hoisted(() => ({ push: vi.fn(), pedir: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: m.push }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson: m.pedir }))

import { CargarAMano } from './cargar-a-mano'

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function mandar(nombre: string) {
  render(<CargarAMano />)
  fireEvent.change(screen.getByLabelText(T.aMano.etiqueta), { target: { value: nombre } })
  fireEvent.click(screen.getByRole('button', { name: T.aMano.boton }))
}

describe('CargarAMano', () => {
  it('manda el nombre y lleva al editor', async () => {
    m.pedir.mockResolvedValue({ data: { id: 9 } })
    mandar('Física II')
    await waitFor(() => expect(m.push).toHaveBeenCalledWith('/admin/programas/9'))
    expect(m.pedir).toHaveBeenCalledWith('/api/admin/programas/manual', expect.objectContaining({ method: 'POST', body: '{"nombre":"Física II"}' }))
  })

  it('sin nombre no pide nada y lo dice', () => {
    mandar('  ')
    expect(m.pedir).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toBe(T.errores.sinNombre)
  })

  it('si falla, muestra el motivo y se queda', async () => {
    m.pedir.mockResolvedValue({ error: 'Falló', status: 500 })
    mandar('F')
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Falló'))
    expect(m.push).not.toHaveBeenCalled()
  })
})
