// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { TarjetaDeTarea } from './tarjeta-de-tarea'
import { MIS_TAREAS_ALUMNO as T } from '@/lib/textos'

/** EQD3.1 · Abrir una tarea con poca señal: a los 6 segundos se dice que puede tardar. */
const tarea = { title: 'Fracciones', questionCount: 5, state: 'disponible' as const, dueAt: null, opensAt: null, attemptsUsed: 0, maxAttempts: null, bestScore: null }
const tarjeta = (abriendo: boolean) => (
  <ul>
    <TarjetaDeTarea assignment={tarea} materia="Matemática" docente="Irina" principal abriendo={abriendo} alEmpezar={() => {}} />
  </ul>
)
const anunciado = () => screen.queryAllByRole('status').filter((r) => r.textContent === T.abriendoLento)
const visible = () => document.querySelector('[data-abriendo-lento]')
const pasan = (ms: number) => act(() => vi.advanceTimersByTime(ms))

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('TarjetaDeTarea · con poca señal (EQD3.1)', () => {
  it('a los 6 segundos lo dice, a la vista y al lector de pantalla', () => {
    const { rerender } = render(tarjeta(false))
    rerender(tarjeta(true))
    pasan(5999)
    expect(visible()).toBeNull()
    expect(anunciado()).toHaveLength(0)
    pasan(1)
    expect(visible()?.textContent).toBe(T.abriendoLento)
    expect(anunciado()).toHaveLength(1)
  })

  it('si abre antes, no se dice nunca y no queda nada pendiente', () => {
    const { rerender } = render(tarjeta(true))
    pasan(3000)
    rerender(tarjeta(false))
    expect(vi.getTimerCount()).toBe(0)
    pasan(10_000)
    expect(visible()).toBeNull()
  })

  it('al abrir después de avisar se va, y el próximo intento vuelve a esperar 6 segundos', () => {
    const { rerender } = render(tarjeta(true))
    pasan(6000)
    rerender(tarjeta(false))
    expect(visible()).toBeNull()
    expect(anunciado()).toHaveLength(0)
    rerender(tarjeta(true))
    expect(visible()).toBeNull()
  })

  it('al desmontar se limpia el temporizador', () => {
    const { unmount } = render(tarjeta(true))
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
