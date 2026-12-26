// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

/** EQC1.6 · Si no baja el código de la capa del cuestionario, se dice y se puede reintentar o salir (antes quedaba «Abriendo…»). */
const chunk = vi.hoisted(() => ({ falla: true }))
vi.mock('./quiz-overlay', () => ({
  get QuizOverlay() {
    if (chunk.falla) throw new Error('ChunkLoadError')
    return function Capa() {
      return <p>la capa</p>
    }
  },
}))
vi.mock('next/dynamic', () => ({
  default: (cargar: () => Promise<React.ComponentType>, opciones: { loading?: () => React.ReactNode }) => {
    if (!opciones.loading) return () => null
    const Perezoso = React.lazy(() => cargar().then((c) => ({ default: c as React.ComponentType<object> })))
    return function Dinamico(props: object) {
      return (
        <React.Suspense fallback={opciones.loading!()}>
          <Perezoso {...props} />
        </React.Suspense>
      )
    }
  },
}))
vi.mock('./onboarding-gate', () => ({ OnboardingGate: ({ children }: { children: React.ReactNode }) => <>{children}</> }))
vi.mock('@/components/ui/toaster', () => ({ Toaster: () => null }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => {} }))

import { AppGuards } from './app-guards'
import { useAppStore } from '@/lib/store'
import { CAPA_QUE_NO_ABRIO as T } from '@/lib/textos'

afterEach(() => {
  cleanup()
  chunk.falla = true
  act(() => useAppStore.setState({ activeView: 'dashboard' }))
})

async function abrir() {
  render(<AppGuards>x</AppGuards>)
  await act(async () => useAppStore.setState({ activeView: 'loading' }))
}

describe('EQC1.6 · la capa del cuestionario no baja', () => {
  it('avisa y «Probar de nuevo» la vuelve a pedir', async () => {
    await abrir()
    expect((await screen.findByRole('alert')).textContent).toContain(T.mensaje)
    chunk.falla = false
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: T.reintentar })))
    expect(await screen.findByText('la capa')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('«Salir» vuelve a la pantalla de antes', async () => {
    await abrir()
    await act(async () => void fireEvent.click(await screen.findByRole('button', { name: T.salir })))
    expect(useAppStore.getState().activeView).toBe('dashboard')
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
