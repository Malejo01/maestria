// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'

let vista = 'home'
const avisar = new Set<() => void>()
vi.mock('@/lib/store', () => ({
  useAppStore: (sel: (s: unknown) => unknown) => {
    const { useSyncExternalStore } = React
    return useSyncExternalStore(
      (cb: () => void) => {
        avisar.add(cb)
        return () => avisar.delete(cb)
      },
      () => sel({ activeView: vista }),
      () => sel({ activeView: vista }),
    )
  },
}))
vi.mock('next/dynamic', () => ({
  default: (cargar: () => Promise<unknown>) => {
    const s = String(cargar)
    return () => <span data-testid={s.includes('quiz-overlay') ? 'overlay' : 'feedback'} />
  },
}))
vi.mock('./onboarding-gate', () => ({ OnboardingGate: ({ children }: { children: React.ReactNode }) => <>{children}</> }))
vi.mock('@/components/ui/toaster', () => ({ Toaster: () => null }))
let rol: string | null = 'ALUMNO'
const usoElReintento = vi.fn()
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: rol ? { user: { role: rol } } : null }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => usoElReintento() }))

import { AppGuards } from './app-guards'

function irA(v: string) {
  vista = v
  act(() => avisar.forEach((f) => f()))
}
afterEach(() => {
  cleanup()
  rol = 'ALUMNO'
  usoElReintento.mockClear()
  window.localStorage.clear()
  vista = 'home'
})

describe('AU4 · AppGuards monta el overlay al primer cuestionario y no lo suelta', () => {
  it('no lo monta en reposo, lo monta con el cuestionario y lo conserva al volver', () => {
    render(<AppGuards>x</AppGuards>)
    expect(screen.queryByTestId('overlay')).toBeNull()
    irA('quiz')
    expect(screen.getByTestId('overlay')).toBeTruthy()
    irA('home')
    expect(screen.getByTestId('overlay')).toBeTruthy()
  })
})

describe('COM9b · el botón de reportar queda después de la capa del cuestionario', () => {
  it('en el DOM el overlay va antes que el botón: Tab, al salir de la capa, llega al botón (que queda fuera del fondo inerte)', () => {
    render(<AppGuards>x</AppGuards>)
    irA('quiz')
    const capa = screen.getByTestId('overlay')
    const boton = screen.getByTestId('feedback')
    expect(capa.compareDocumentPosition(boton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('EQB7.1 · el reintento de pendientes no le pide el id a un docente sin pendientes', () => {
  it('el alumno lo reintenta como siempre', () => {
    render(<AppGuards>x</AppGuards>)
    expect(usoElReintento).toHaveBeenCalled()
  })
  it('el docente sin nada pendiente no lo monta (no pide /api/student/viewer)', () => {
    rol = 'DOCENTE'
    render(<AppGuards>x</AppGuards>)
    expect(usoElReintento).not.toHaveBeenCalled()
  })
  it('el docente con un pendiente en el dispositivo lo reintenta', () => {
    rol = 'DOCENTE'
    window.localStorage.setItem('maestria:pendiente:u1:c1', '{}')
    render(<AppGuards>x</AppGuards>)
    expect(usoElReintento).toHaveBeenCalled()
  })
})
