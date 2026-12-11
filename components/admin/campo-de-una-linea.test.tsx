// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { CampoDeUnaLinea, sinSaltosDeLinea } from './campo-de-una-linea'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('sinSaltosDeLinea', () => {
  it('aplana saltos y recorta lo que los rodea', () => {
    expect(sinSaltosDeLinea('a\nb')).toBe('a b')
    expect(sinSaltosDeLinea('a  \r\n  b\n\nc')).toBe('a b c')
    expect(sinSaltosDeLinea('sin saltos')).toBe('sin saltos')
  })
})

describe('CampoDeUnaLinea', () => {
  it('sin field-sizing ajusta el alto al contenido', () => {
    vi.stubGlobal('CSS', { supports: () => false })
    const proto = HTMLTextAreaElement.prototype
    const original = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollHeight')
    Object.defineProperty(proto, 'scrollHeight', { configurable: true, get: () => 87 })
    render(<CampoDeUnaLinea aria-label="x" value="algo" onChange={() => {}} />)
    expect((screen.getByLabelText('x') as HTMLTextAreaElement).style.height).toBe('87px')
    if (original) Object.defineProperty(Element.prototype, 'scrollHeight', original)
    delete (proto as unknown as Record<string, unknown>).scrollHeight
  })

  it('con field-sizing no toca el alto', () => {
    vi.stubGlobal('CSS', { supports: () => true })
    render(<CampoDeUnaLinea aria-label="y" value="algo" onChange={() => {}} />)
    expect((screen.getByLabelText('y') as HTMLTextAreaElement).style.height).toBe('')
  })

  it('un onKeyDown propio que previene Enter no se pisa', () => {
    const alTeclear = vi.fn()
    render(<CampoDeUnaLinea aria-label="z" value="" onChange={() => {}} onKeyDown={alTeclear} />)
    fireEvent.keyDown(screen.getByLabelText('z'), { key: 'a' })
    expect(alTeclear).toHaveBeenCalledTimes(1)
  })

  it('BR1g · Enter fuera de una composición no agrega una línea nueva', () => {
    render(<CampoDeUnaLinea aria-label="e" value="" onChange={() => {}} />)
    expect(fireEvent.keyDown(screen.getByLabelText('e'), { key: 'Enter' })).toBe(false)
  })

  it('BR1g · Enter que confirma una composición (IME) no se bloquea', () => {
    render(<CampoDeUnaLinea aria-label="i" value="" onChange={() => {}} />)
    const campo = screen.getByLabelText('i')
    // `isComposing` en el evento nativo
    expect(fireEvent.keyDown(campo, { key: 'Enter', isComposing: true })).toBe(true)
    // Safari: sin isComposing, el keydown de la confirmación trae keyCode 229
    expect(fireEvent.keyDown(campo, { key: 'Enter', keyCode: 229 })).toBe(true)
  })
})
