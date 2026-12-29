// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** L42 (C550) · Desactivar avisa si falla, los botones dicen qué código y los campos miden 44 px. */
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
const pedirJson = vi.fn()
vi.mock('@/lib/pedir-json', () => ({ pedirJson: (...a: unknown[]) => pedirJson(...a) }))

import { CrearCodigo, DesactivarCodigo } from './codigos'

beforeEach(() => {
  pedirJson.mockReset()
  refresh.mockReset()
})
afterEach(cleanup)

describe('C550 · desactivar un código', () => {
  it.each([
    [true, 'Desactivar PRUEBA-10', 'Desactivar'],
    [false, 'Volver a activar PRUEBA-10', 'Volver a activar'],
  ])('activo=%s: el nombre accesible lleva el código', (activo, nombre, texto) => {
    render(<DesactivarCodigo id={1} codigo="PRUEBA-10" activo={activo} />)
    expect(screen.getByRole('button', { name: nombre }).textContent).toBe(texto)
  })

  it('si falla, lo avisa; al volver a probar bien, el aviso se va', async () => {
    pedirJson.mockResolvedValueOnce({ error: 'x' }).mockResolvedValueOnce({ data: { ok: true } })
    render(<DesactivarCodigo id={1} codigo="PRUEBA-10" activo />)
    fireEvent.click(screen.getByRole('button'))
    expect((await screen.findByRole('alert')).textContent).toBe('No se pudo cambiar el código. Probá de nuevo.')
    fireEvent.click(screen.getByRole('button'))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(refresh).toHaveBeenCalledTimes(1)
  })
})

describe('C550 · el formulario', () => {
  it('los campos miden 44 px y «Forma» va con la misma mayúscula que «Para»', () => {
    const { container } = render(<CrearCodigo />)
    const campos = Array.from(container.querySelectorAll('select, input:not([type="checkbox"])'))
    expect(campos).toHaveLength(8)
    for (const c of campos) expect(c.className.split(' ')).toContain('h-11')
    expect(Array.from(screen.getByRole('combobox', { name: 'Forma' }).querySelectorAll('option'), (o) => o.textContent)).toEqual(['Mensual', 'Pase', 'Mensual o pase'])
  })
})
