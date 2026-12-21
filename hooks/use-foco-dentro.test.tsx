// @vitest-environment jsdom
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useFocoDentro } from './use-foco-dentro'

afterEach(cleanup)
// jsdom no calcula cajas: se simula que todo lo conectado se dibuja.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
})
afterEach(() => vi.restoreAllMocks())

function Capa({ activa = true, conControles = true }: { activa?: boolean; conControles?: boolean }) {
  const capa = useRef<HTMLDivElement>(null)
  useFocoDentro(capa, activa)
  return (
    <div>
      <button>Afuera</button>
      <div ref={capa} tabIndex={-1} data-testid="capa" role="dialog" aria-modal="true">
        {conControles ? (
          <>
            <button>Primero</button>
            <button disabled>Apagado</button>
            <button>Ultimo</button>
          </>
        ) : (
          <p>Nada para tocar</p>
        )}
      </div>
    </div>
  )
}

const tab = (shiftKey = false) => fireEvent.keyDown(document, { key: 'Tab', shiftKey })

describe('useFocoDentro · CS3', () => {
  it('Tab en el último control salta al primero', () => {
    render(<Capa />)
    screen.getByText('Ultimo').focus()
    tab()
    expect(document.activeElement).toBe(screen.getByText('Primero'))
  })

  it('Mayús+Tab en el primero salta al último (y el deshabilitado no cuenta)', () => {
    render(<Capa />)
    screen.getByText('Primero').focus()
    tab(true)
    expect(document.activeElement).toBe(screen.getByText('Ultimo'))
  })

  it('con el foco fuera de la capa, Tab lo trae al primero', () => {
    render(<Capa />)
    screen.getByText('Afuera').focus()
    tab()
    expect(document.activeElement).toBe(screen.getByText('Primero'))
  })

  it('una capa sin controles enfocables se queda el foco', () => {
    render(<Capa conControles={false} />)
    screen.getByText('Afuera').focus()
    tab()
    expect(document.activeElement).toBe(screen.getByTestId('capa'))
  })

  it('no hace nada si no está activa', () => {
    render(<Capa activa={false} />)
    screen.getByText('Ultimo').focus()
    tab()
    expect(document.activeElement).toBe(screen.getByText('Ultimo'))
  })

  it('no actúa con un diálogo de Radix abierto encima', () => {
    render(<Capa />)
    const radix = document.createElement('div')
    radix.setAttribute('role', 'dialog')
    radix.setAttribute('data-state', 'open')
    document.body.appendChild(radix)
    screen.getByText('Ultimo').focus()
    const antes = tab
    antes()
    expect(document.activeElement).toBe(screen.getByText('Ultimo'))
    radix.remove()
  })

  it('CU5 · tampoco actúa con un AlertDialog de Radix (role alertdialog) abierto encima', () => {
    render(<Capa />)
    const radix = document.createElement('div')
    radix.setAttribute('role', 'alertdialog')
    radix.setAttribute('data-state', 'open')
    document.body.appendChild(radix)
    screen.getByText('Ultimo').focus()
    tab()
    expect(document.activeElement).toBe(screen.getByText('Ultimo'))
    radix.remove()
  })

  it('un solo keydown: se saca al desactivarse', () => {
    const agregar = vi.spyOn(document, 'addEventListener')
    const quitar = vi.spyOn(document, 'removeEventListener')
    const { rerender } = render(<Capa />)
    expect(agregar.mock.calls.filter(([t]) => t === 'keydown')).toHaveLength(1)
    rerender(<Capa activa={false} />)
    expect(quitar.mock.calls.filter(([t]) => t === 'keydown')).toHaveLength(1)
  })
})
