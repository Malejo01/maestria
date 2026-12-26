import { describe, expect, it, vi } from 'vitest'
import { tomarToqueTemprano, VENCE_EL_TOQUE_MS } from './toque-temprano'

const aviso = (abierto: boolean) => {
  const el = { matches: vi.fn(() => abierto), hidePopover: vi.fn(() => void (abierto = false)) }
  return el as unknown as HTMLElement & { hidePopover: ReturnType<typeof vi.fn> }
}

describe('EQC2.2 · tomarToqueTemprano', () => {
  it('con el aviso abierto hay un toque, y se toma una sola vez', () => {
    const el = aviso(true)
    expect(tomarToqueTemprano(el, 4_000)).toBe(true)
    expect(el.hidePopover).toHaveBeenCalledTimes(1)
    expect(tomarToqueTemprano(el, 4_000)).toBe(false)
  })
  it('sin toque, o sin aviso, nada', () => {
    expect(tomarToqueTemprano(aviso(false), 4_000)).toBe(false)
    expect(tomarToqueTemprano(null, 4_000)).toBe(false)
  })
  it('si la página tardó demasiado el toque ya no vale, pero el aviso se cierra igual', () => {
    const el = aviso(true)
    expect(tomarToqueTemprano(el, VENCE_EL_TOQUE_MS + 1)).toBe(false)
    expect(el.hidePopover).toHaveBeenCalled()
  })
  it('un navegador que no conoce :popover-open no rompe', () => {
    const el = { matches: () => { throw new SyntaxError('selector') } } as unknown as HTMLElement
    expect(tomarToqueTemprano(el, 1)).toBe(false)
  })
})
