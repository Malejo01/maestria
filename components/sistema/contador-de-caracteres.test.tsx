// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { ContadorDeCaracteres } from './contador-de-caracteres'

afterEach(cleanup)

const estado = (container: HTMLElement) => container.querySelector('[role="status"]') as HTMLElement
const visible = (container: HTMLElement) => container.querySelector('[aria-hidden="true"]')?.textContent

describe('LS413 · ContadorDeCaracteres', () => {
  it('lejos del tope no muestra nada y la región viva está montada y vacía', () => {
    const { container } = render(<ContadorDeCaracteres largo={10} max={100} />)
    expect(visible(container)).toBe('')
    expect(estado(container)).not.toBeNull()
    expect(estado(container).textContent).toBe('')
    expect(estado(container).className).toContain('empty:sr-only')
  })
  it('desde el 80 % muestra «N de M» (sin avisar todavía al lector)', () => {
    const { container } = render(<ContadorDeCaracteres largo={80} max={100} />)
    expect(visible(container)).toBe('80 de 100')
    expect(estado(container).textContent).toBe('')
  })
  it('desde el 90 % avisa con un texto fijo, igual en 90 y en 99 (no repite en cada letra)', () => {
    const a = render(<ContadorDeCaracteres largo={90} max={100} />)
    const textoA = estado(a.container).textContent
    a.unmount()
    const b = render(<ContadorDeCaracteres largo={99} max={100} />)
    expect(textoA).toMatch(/acercando/)
    expect(estado(b.container).textContent).toBe(textoA)
  })
  it('al tope dice que llegó al máximo', () => {
    const { container } = render(<ContadorDeCaracteres largo={100} max={100} />)
    expect(visible(container)).toBe('100 de 100')
    expect(estado(container).textContent).toMatch(/Llegaste al máximo de 100/)
  })
  it('el mismo nodo de la región sigue montado al cruzar el umbral (un lector anuncia lo que cambia)', () => {
    const { container, rerender } = render(<ContadorDeCaracteres largo={50} max={100} />)
    const region = estado(container)
    rerender(<ContadorDeCaracteres largo={95} max={100} />)
    expect(estado(container)).toBe(region)
    expect(region.textContent).toMatch(/acercando/)
  })
})
