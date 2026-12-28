// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { OnboardingGate } from './onboarding-gate'

let estado: { data: unknown; status: 'loading' | 'authenticated' | 'unauthenticated' } = { data: null, status: 'loading' }
let ruta = '/teacher'
vi.mock('next/navigation', () => ({ usePathname: () => ruta }))
vi.mock('next-auth/react', () => ({ useSession: () => estado }))
vi.mock('@/components/entrada/bienvenida', () => ({ Bienvenida: () => <p>Bienvenida</p> }))

afterEach(() => {
  cleanup()
  ruta = '/teacher'
})

describe('AM8 · el caparazón no espera a la sesión', () => {
  it('mientras la sesión carga dibuja el contenido en lugar de nada', () => {
    estado = { data: null, status: 'loading' }
    render(
      <OnboardingGate>
        <p>La pantalla</p>
      </OnboardingGate>,
    )
    expect(screen.getByText('La pantalla')).toBeTruthy()
  })

  it('con la sesión ya conocida y el alta terminada, dibuja el contenido', () => {
    estado = { data: { user: { isOnboarded: true } }, status: 'authenticated' }
    render(
      <OnboardingGate>
        <p>La pantalla</p>
      </OnboardingGate>,
    )
    expect(screen.getByText('La pantalla')).toBeTruthy()
  })

  it('con la sesión conocida y el alta sin terminar, pide la bienvenida', async () => {
    estado = { data: { user: { isOnboarded: false } }, status: 'authenticated' }
    render(
      <OnboardingGate>
        <p>La pantalla</p>
      </OnboardingGate>,
    )
    expect(screen.queryByText('La pantalla')).toBeNull()
  })
})

describe('EQD9.2 · mientras la bienvenida se guarda', () => {
  const pantalla = () => (
    <OnboardingGate>
      <p>La pantalla</p>
    </OnboardingGate>
  )

  it('con la sesión en `loading` por `update()` sigue la bienvenida y la app no se monta', async () => {
    estado = { data: { user: { isOnboarded: false } }, status: 'authenticated' }
    const { rerender } = render(pantalla())
    expect(await screen.findByText('Bienvenida')).toBeTruthy()
    estado = { data: { user: { isOnboarded: false } }, status: 'loading' }
    rerender(pantalla())
    expect(screen.getByText('Bienvenida')).toBeTruthy()
    expect(screen.queryByText('La pantalla')).toBeNull()
    estado = { data: { user: { isOnboarded: true } }, status: 'authenticated' }
    rerender(pantalla())
    expect(screen.getByText('La pantalla')).toBeTruthy()
  })

  it('con el alta ya hecha, `update()` no tapa la pantalla', () => {
    estado = { data: { user: { isOnboarded: true } }, status: 'loading' }
    render(pantalla())
    expect(screen.getByText('La pantalla')).toBeTruthy()
  })
})

describe('CW2 · el link de invitación a un instituto', () => {
  it('una cuenta sin la bienvenida terminada ve la invitación, no la bienvenida', () => {
    estado = { data: { user: { isOnboarded: false } }, status: 'authenticated' }
    ruta = '/teacher/institucion/unirse/abc_DEF-123'
    render(
      <OnboardingGate>
        <p>La pantalla</p>
      </OnboardingGate>,
    )
    expect(screen.getByText('La pantalla')).toBeTruthy()
  })

  it('en cualquier otra ruta de /teacher sigue pidiendo la bienvenida', () => {
    estado = { data: { user: { isOnboarded: false } }, status: 'authenticated' }
    ruta = '/teacher/institucion/cursos'
    render(
      <OnboardingGate>
        <p>La pantalla</p>
      </OnboardingGate>,
    )
    expect(screen.queryByText('La pantalla')).toBeNull()
  })
})
