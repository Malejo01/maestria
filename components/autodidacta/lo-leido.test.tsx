// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { LoLeido } from './lo-leido'
import { seleccionInicial, type UnidadLeida } from '@/lib/temario-elegido'

afterEach(cleanup)

const U: UnidadLeida[] = [
  { name: 'Unidad 1', topics: [{ name: 'Fracciones' }, { name: 'Decimales' }] },
  { name: 'Unidad 2', topics: [{ name: 'Geometría' }] },
]

function Con({ simple = false }: { simple?: boolean }) {
  const [s, setS] = useState(() => seleccionInicial(U))
  return <LoLeido unidades={U} seleccion={s} alCambiar={setS} simple={simple} />
}

describe('BI7e + CG2 · LoLeido', () => {
  it('muestra el rótulo, la ayuda, las unidades y sus temas con casillas marcadas y con nombre', () => {
    const { container } = render(<Con />)
    expect(screen.getByText('Ver lo que leímos')).toBeTruthy()
    expect(screen.getByText('Desmarcá lo que no entra en tu examen o lo que no es un tema.')).toBeTruthy()
    expect(screen.getAllByRole('checkbox')).toHaveLength(5)
    expect((screen.getByRole('checkbox', { name: 'Fracciones' }) as HTMLInputElement).checked).toBe(true)
    expect(screen.getByText('Vas a crear la materia con 2 unidades y 3 temas.')).toBeTruthy()
    expect(container.querySelector('details')?.hasAttribute('open')).toBe(false)
    expect(container.querySelector('summary svg')?.getAttribute('aria-hidden')).toBe('true')
    expect(screen.queryByRole('note')).toBeNull()
  })
  it('desmarcar todos los temas de una unidad desmarca la unidad y actualiza el contador', () => {
    render(<Con />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Geometría' }))
    expect((screen.getByRole('checkbox', { name: 'Unidad 2' }) as HTMLInputElement).checked).toBe(false)
    expect(screen.getByText('Vas a crear la materia con 1 unidad y 2 temas.')).toBeTruthy()
  })
  it('con lectura simple: aviso y lista abierta', () => {
    const { container } = render(<Con simple />)
    expect(screen.getByRole('note').textContent).toContain('método simple')
    expect(container.querySelector('details')?.hasAttribute('open')).toBe(true)
  })
  it('cada casilla está dentro de una fila de al menos 44 px (min-h-11) y se maneja con teclado (es una casilla nativa)', () => {
    render(<Con />)
    for (const c of screen.getAllByRole('checkbox')) {
      expect(c.closest('label')?.className).toContain('min-h-11')
      expect(c.getAttribute('tabindex')).toBeNull()
    }
  })
})
