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

describe('CG7b · LoLeido', () => {
  it('la casilla de la unidad queda indeterminada con algún tema desmarcado, y marcar la completa', () => {
    render(<Con />)
    const unidad = screen.getByRole('checkbox', { name: 'Unidad 1' }) as HTMLInputElement
    expect(unidad.indeterminate).toBe(false)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Decimales' }))
    expect(unidad.indeterminate).toBe(true)
    fireEvent.click(unidad)
    expect(unidad.indeterminate).toBe(false)
    expect(unidad.checked).toBe(true)
    expect((screen.getByRole('checkbox', { name: 'Decimales' }) as HTMLInputElement).checked).toBe(true)
  })
  it('el tema desmarcado se ve atenuado y tachado; el marcado no', () => {
    render(<Con />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Fracciones' }))
    expect(screen.getByText('Fracciones').getAttribute('data-desmarcado')).toBe('')
    expect(screen.getByText('Decimales').getAttribute('data-desmarcado')).toBeNull()
  })
  it('el contador es role=status y con pocos temas no es pegajoso ni acota la lista', () => {
    const { container } = render(<Con />)
    const c = screen.getByRole('status')
    expect(c.textContent).toContain('Vas a crear')
    expect(c.className).not.toContain('sticky')
    expect(container.querySelector('[data-lista-de-temas]')?.getAttribute('data-lista-acotada')).toBeNull()
  })
  it('con más de 30 temas: lista con alto máximo y contador pegajoso abajo', () => {
    const muchas: UnidadLeida[] = [{ name: 'Unidad larga', topics: Array.from({ length: 31 }, (_, k) => ({ name: `Tema ${k}` })) }]
    function Larga() {
      const [s, setS] = useState(() => seleccionInicial(muchas))
      return <LoLeido unidades={muchas} seleccion={s} alCambiar={setS} />
    }
    const { container } = render(<Larga />)
    expect(container.querySelector('[data-lista-de-temas]')?.className).toContain('max-h-80')
    expect(screen.getByRole('status').className).toContain('sticky')
    expect(screen.getByRole('status').className).toContain('bottom-0')
  })
})
