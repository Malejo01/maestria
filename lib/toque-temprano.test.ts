import { describe, expect, it, vi } from 'vitest'
import { tomarToqueTemprano } from './toque-temprano'

const aviso = (abierto: boolean) => {
  const el = { matches: vi.fn(() => abierto), hidePopover: vi.fn(() => void (abierto = false)) }
  return el as unknown as HTMLElement & { hidePopover: ReturnType<typeof vi.fn> }
}

describe('EQC2.2 · tomarToqueTemprano', () => {
  it('con el aviso abierto hay un toque, y se toma una sola vez', () => {
    const el = aviso(true)
    expect(tomarToqueTemprano(el)).toBe(true)
    expect(el.hidePopover).toHaveBeenCalledTimes(1)
    expect(tomarToqueTemprano(el)).toBe(false)
  })
  it('sin toque, o sin aviso, nada', () => {
    expect(tomarToqueTemprano(aviso(false))).toBe(false)
    expect(tomarToqueTemprano(null)).toBe(false)
  })
  it('un navegador que no conoce :popover-open no rompe', () => {
    const el = { matches: () => { throw new SyntaxError('selector') } } as unknown as HTMLElement
    expect(tomarToqueTemprano(el)).toBe(false)
  })
})
