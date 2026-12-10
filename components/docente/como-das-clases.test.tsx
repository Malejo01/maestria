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

describe('ComoDasClases · BJ9', () => {
  it('con «Las dos» elegida el diálogo dice «Las dos…» y que la vista se guarda en este dispositivo; con «En un curso», no', async () => {
    render(<ComoDasClases actual={A} alGuardar={() => {}} />)
    await userEvent.click(document.querySelector('[data-modalidad="las-dos"]')!)
    expect(document.querySelector('[data-que-cambia]')?.textContent).toBe(T.dialogo.queCambia.lasDos)
    expect(document.querySelector('[data-solo-en-este-dispositivo]')?.textContent).toBe(T.dialogo.seGuardaEnEsteDispositivo)
    await userEvent.click(document.querySelector('[data-modalidad="curso"]')!)
    expect(document.querySelector('[data-que-cambia]')?.textContent).toBe(T.dialogo.queCambia.curso)
    expect(document.querySelector('[data-solo-en-este-dispositivo]')).toBeNull()
  })

  it('el radiogroup no usa listas (axe: listitem) y un solo radio entra al Tab', () => {
    render(<ComoDasClases actual={A} alGuardar={() => {}} />)
    const grupo = document.querySelector('[role="radiogroup"]')!
    expect(grupo.querySelector('ul, li')).toBeNull()
    const tabs = [...grupo.querySelectorAll('[role="radio"]')].filter((r) => r.getAttribute('tabindex') === '0')
    expect(tabs).toHaveLength(1)
    expect(tabs[0].getAttribute('data-modalidad')).toBe(A)
  })

  it('las flechas mueven la marca y el foco', async () => {
    render(<ComoDasClases actual={A} alGuardar={() => {}} />)
    const primero = document.querySelector(`[data-modalidad="${A}"]`) as HTMLElement
    primero.focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(marcada()).toBe('curso')
    expect(document.activeElement?.getAttribute('data-modalidad')).toBe('curso')
    await userEvent.keyboard('{ArrowUp}')
    expect(marcada()).toBe(A)
  })

  it('con ninguna elegida, ↓/→ van a la primera y ↑/← a la última', async () => {
    render(<ComoDasClases actual={null} alGuardar={() => {}} />)
    const grupo = document.querySelector('[data-modalidad="particular"]') as HTMLElement
    grupo.focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(marcada()).toBe('particular')
    cleanup()
    render(<ComoDasClases actual={null} alGuardar={() => {}} />)
    ;(document.querySelector('[data-modalidad="particular"]') as HTMLElement).focus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(marcada()).toBe('las-dos')
    expect(document.activeElement?.getAttribute('data-modalidad')).toBe('las-dos')
  })

  it('Home va a la primera y End a la última', async () => {
    render(<ComoDasClases actual={A} alGuardar={() => {}} />)
    ;(document.querySelector(`[data-modalidad="${A}"]`) as HTMLElement).focus()
    await userEvent.keyboard('{End}')
    expect(document.activeElement?.getAttribute('data-modalidad')).toBe('las-dos')
    await userEvent.keyboard('{Home}')
    expect(document.activeElement?.getAttribute('data-modalidad')).toBe(A)
    expect(marcada()).toBe(A)
  })
})
