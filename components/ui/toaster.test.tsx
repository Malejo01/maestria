// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { Toaster } from './toaster'
import { toast } from '@/hooks/use-toast'

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const estado = () => document.querySelector('li[data-state]')?.getAttribute('data-state') ?? null

/** LS405 · Un aviso de error largo no se va a los 5 s de Radix: dura ~1 s cada 15 caracteres. */
describe('Toaster · duración', () => {
  it('un aviso común se cierra a los 5 s (el tiempo por defecto)', () => {
    render(<Toaster />)
    act(() => { toast({ title: 'Listo' }) })
    expect(estado()).toBe('open')
    act(() => { vi.advanceTimersByTime(5200) })
    expect(estado()).not.toBe('open')
  })

  it('un error largo sigue abierto pasados los 5 s y se cierra cuando alcanzó para leerlo', () => {
    render(<Toaster />)
    act(() => { toast({ variant: 'destructive', title: 'No se pudo guardar', description: 'x'.repeat(280) }) })
    act(() => { vi.advanceTimersByTime(12_000) })
    expect(estado()).toBe('open')
    act(() => { vi.advanceTimersByTime(8000) })
    expect(estado()).not.toBe('open')
  })
})
