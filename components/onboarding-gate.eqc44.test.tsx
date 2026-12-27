// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OnboardingGate } from './onboarding-gate'

/** EQC4.4 · Lo elegido en la entrada no le queda a la próxima persona que use el aparato. */
const sesion = vi.hoisted(() => ({ valor: { data: null as unknown, status: 'loading' as string } }))
vi.mock('next-auth/react', () => ({ useSession: () => sesion.valor }))
vi.mock('next/navigation', () => ({ usePathname: () => '/teacher' }))
vi.mock('next/dynamic', () => ({ default: () => () => <p>Bienvenida</p> }))

const ROL = 'maestria-rol-elegido'
const MODALIDAD = 'maestria-modalidad-elegida'
const abrir = (status: string, isOnboarded?: boolean) => {
  sesion.valor = { status, data: status === 'authenticated' ? { user: { isOnboarded } } : null }
  return render(<OnboardingGate><p>La app</p></OnboardingGate>)
}

beforeEach(() => {
  localStorage.setItem(ROL, 'docente')
  localStorage.setItem(MODALIDAD, 'curso')
})
afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('EQC4.4 · el rol recordado de la entrada', () => {
  it('una cuenta que ya tiene rol lo olvida al entrar', () => {
    abrir('authenticated', true)
    expect(screen.getByText('La app')).toBeTruthy()
    expect(localStorage.getItem(ROL)).toBeNull()
    expect(localStorage.getItem(MODALIDAD)).toBeNull()
  })

  it.each([
    ['una cuenta nueva: lo usa la bienvenida', 'authenticated', false],
    ['mientras carga la sesión', 'loading', undefined],
    ['sin sesión: todavía va y vuelve de Google', 'unauthenticated', undefined],
  ])('%s, queda', (_, status, onboarded) => {
    abrir(status, onboarded)
    expect(localStorage.getItem(ROL)).toBe('docente')
    expect(localStorage.getItem(MODALIDAD)).toBe('curso')
  })
})
