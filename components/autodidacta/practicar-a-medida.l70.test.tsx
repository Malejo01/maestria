// @vitest-environment jsdom
/** L70-3 · La cantidad fuera de rango se ve y se anuncia como error. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PracticarAMedida } from './practicar-a-medida'
import { AUTODIDACTA } from '@/lib/textos'

const T = AUTODIDACTA.practicar
afterEach(cleanup)

describe('PracticarAMedida · cantidad fuera de rango', () => {
  it('avisa con role="alert" en color de error y marca el campo', () => {
    render(<PracticarAMedida unidades={[{ id: 'u1', name: 'Números', topics: [{ id: 't1', name: 'Fracciones' }] }]} estados={[]} onEmpezar={vi.fn()} />)
    const campo = screen.getByLabelText(new RegExp(T.cantidadCampo))
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.change(campo, { target: { value: '99' } })
    const aviso = screen.getByRole('alert')
    expect(aviso.textContent).toBe(T.cantidadFuera)
    expect(aviso.className.split(' ')).toContain('text-flojo')
    expect(campo.getAttribute('aria-invalid')).toBe('true')
    expect(campo.className).toContain('aria-[invalid=true]:border-flojo')
  })
})
