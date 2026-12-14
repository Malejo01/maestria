// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { CampoCodigo } from './campo-codigo'
import { JOIN_CODE_LENGTH } from '@/lib/classrooms'
import { ENTRADA } from '@/lib/textos'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

afterEach(cleanup)

describe('LS122 · CampoCodigo: «el código está incompleto» se anuncia en una región que ya estaba', () => {
  it('la región viva existe antes del texto y el texto entra en el mismo nodo', () => {
    const { container } = render(<CampoCodigo />)
    const region = container.querySelector('[role="status"]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    // jsdom no aplica CSS: la clase es lo único que distingue «se oculta sin salir del árbol» de `empty:hidden`.
    expect(region.className).toContain('empty:sr-only')
    expect(region.className).not.toContain('empty:hidden')
    expect(region.textContent).toBe('')
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'AB' } })
    fireEvent.submit(container.querySelector('form')!)
    expect(container.querySelector('[role="status"]')).toBe(region)
    expect(region.textContent).toBe(ENTRADA.codigo.incompleto(JOIN_CODE_LENGTH))
  })
})
