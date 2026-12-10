// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MODALIDADES } from '@/lib/modalidad'
import { MODALIDAD as T } from '@/lib/textos'

let abierto = '1'
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(`comoDasClases=${abierto}`),
}))
vi.mock('@/lib/pedir-json', () => ({ pedirJson: vi.fn(async () => ({ error: 'x' })) }))

import { ComoDasClases } from './como-das-clases'

const [A, B] = MODALIDADES
const marcada = () => document.querySelector('[role="radio"][aria-checked="true"]')?.getAttribute('data-modalidad') ?? null

afterEach(() => {
  cleanup()
  abierto = '1'
})

describe('ComoDasClases: reinicio al reabrir o al cambiar el plan', () => {
  it('al cambiar `actual` estando abierto, vuelve a lo vigente y limpia el error', async () => {
    const { rerender } = render(<ComoDasClases actual={A} alGuardar={() => {}} />)
    expect(marcada()).toBe(A)
    await userEvent.click(document.querySelector(`[data-modalidad="${B}"]`)!)
    expect(marcada()).toBe(B)
    await userEvent.click(screen.getByRole('button', { name: T.dialogo.confirmar }))
    expect(screen.queryByRole('alert')).not.toBeNull()
    rerender(<ComoDasClases actual={null} alGuardar={() => {}} />)
    expect(marcada()).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('al reabrir parte de `actual` y sin error', async () => {
    const { rerender } = render(<ComoDasClases actual={A} alGuardar={() => {}} />)
    await userEvent.click(document.querySelector(`[data-modalidad="${B}"]`)!)
    expect(marcada()).toBe(B)
    abierto = '0'
    rerender(<ComoDasClases actual={A} alGuardar={() => {}} />)
    abierto = '1'
    rerender(<ComoDasClases actual={A} alGuardar={() => {}} />)
    expect(marcada()).toBe(A)
  })

  it('«Las dos» se marca con modalidad curso y perfil ambos; «En un curso» con curso solo (BJ1)', () => {
    localStorage.setItem('maestria:inicio', 'ambos')
    document.cookie = 'maestria_inicio=ambos; path=/'
    render(<ComoDasClases actual="curso" alGuardar={() => {}} />)
    expect(marcada()).toBe('las-dos')
    localStorage.removeItem('maestria:inicio')
    document.cookie = 'maestria_inicio=; path=/; max-age=0'
  })
})
