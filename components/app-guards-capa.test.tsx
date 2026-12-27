// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** EQC1.6 · Si no baja el código de la capa del cuestionario, se dice y se puede reintentar o salir (antes quedaba «Abriendo…»). */
// `demora`: lo que tarda en bajar el código. `real`: la capa de verdad en lugar del doble.
const chunk = vi.hoisted(() => ({ falla: true, demora: 0, real: false }))
const sentry = vi.hoisted(() => ({ captureException: vi.fn() }))
vi.mock('@sentry/nextjs', () => sentry)
vi.mock('./quiz-overlay', async (original) => {
  const deVerdad = await original<typeof import('./quiz-overlay')>()
  const Capa = () => <p>la capa</p>
  return {
    get QuizOverlay() {
      if (chunk.falla) throw new Error('ChunkLoadError')
      return chunk.real ? deVerdad.QuizOverlay : Capa
    },
  }
})
vi.mock('next/dynamic', () => ({
  default: (cargar: () => Promise<React.ComponentType>, opciones: { loading?: () => React.ReactNode }) => {
    if (!opciones.loading) return () => null
    const Perezoso = React.lazy(() =>
      (chunk.demora ? new Promise((r) => setTimeout(r, chunk.demora)) : Promise.resolve()).then(cargar).then((c) => ({ default: c as React.ComponentType<object> })),
    )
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
  chunk.demora = 0
  chunk.real = false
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

  it('después de «Salir», el próximo cuestionario vuelve a pedir el código', async () => {
    await abrir()
    await act(async () => void fireEvent.click(await screen.findByRole('button', { name: T.salir })))
    expect(screen.queryByRole('status')).toBeNull()
    chunk.falla = false
    await act(async () => useAppStore.setState({ activeView: 'loading' }))
    expect(await screen.findByText('la capa')).toBeTruthy()
  })

  it('toma el foco, deja inerte el fondo y al salir lo devuelve a quien abrió', async () => {
    render(
      <AppGuards>
        <button type="button">Empezar tarea</button>
      </AppGuards>,
    )
    const abrio = screen.getByRole('button', { name: 'Empezar tarea' })
    act(() => abrio.focus())
    await act(async () => useAppStore.setState({ activeView: 'loading' }))
    expect(document.activeElement).toBe(await screen.findByRole('button', { name: T.reintentar }))
    expect(abrio.closest('[inert]')).not.toBeNull()
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: T.salir })))
    expect(abrio.closest('[inert]')).toBeNull()
    expect(document.activeElement).toBe(abrio)
  })

  it('tras «Probar de nuevo», al cerrar la capa que llegó el foco vuelve a quien abrió', async () => {
    render(
      <AppGuards>
        <button type="button">Empezar tarea</button>
      </AppGuards>,
    )
    const abrio = screen.getByRole('button', { name: 'Empezar tarea' })
    act(() => abrio.focus())
    await act(async () => useAppStore.setState({ activeView: 'loading' }))
    chunk.falla = false
    await act(async () => void fireEvent.click(await screen.findByRole('button', { name: T.reintentar })))
    await screen.findByText('la capa')
    await act(async () => useAppStore.setState({ activeView: 'dashboard' }))
    expect(document.activeElement).toBe(abrio)
  })

  it('queda reportado a Sentry y ofrece recargar la página, no solo culpar a la conexión', async () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    await abrir()
    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent).toContain('recargá la página')
    expect(sentry.captureException).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ tags: expect.objectContaining({ seccion: 'cuestionario' }) }))
    fireEvent.click(screen.getByRole('button', { name: T.recargar }))
    expect(reload).toHaveBeenCalled()
    vi.unstubAllGlobals()
  })
})

describe('EQC5.1 · «atrás» con «No pudimos abrirlo»', () => {
  it('hace lo mismo que «Salir» y no deja un «atrás» de más', async () => {
    const pausa = () => act(async () => void (await new Promise((r) => setTimeout(r, 80))))
    await pausa() // que las capas de los casos anteriores terminen de sacar su entrada
    window.history.pushState({ n: 'antes' }, '', '/antes')
    window.history.pushState({ n: 'abajo', __NA: true }, '', '/abajo')
    await abrir()
    await screen.findByRole('alert')
    // Se espera la condición y no un tiempo fijo: con la máquina cargada, 80 ms no alcanzaban para que jsdom moviera el historial.
    await waitFor(() => expect(window.history.state).not.toEqual({ n: 'abajo', __NA: true }))
    await pausa()
    act(() => window.history.back())
    await waitFor(() => {
      expect(useAppStore.getState().activeView).toBe('dashboard')
      expect(screen.queryByRole('alert')).toBeNull()
      expect(window.history.state).toEqual({ n: 'abajo', __NA: true })
    })
    await pausa() // y queda ahí: no hay otro «atrás» en camino
    expect(window.history.state).toEqual({ n: 'abajo', __NA: true })
  })
})

describe('EQC1.6 · el código tarda en bajar', () => {
  const esperar = (ms: number) => act(async () => void (await new Promise((r) => setTimeout(r, ms))))

  it('«Abriendo…» toma el foco y deja inerte el fondo, y al cerrar la capa el foco vuelve a quien abrió', async () => {
    render(
      <AppGuards>
        <main id="contenido" tabIndex={-1}>
          <button type="button">Empezar tarea</button>
        </main>
      </AppGuards>,
    )
    const abrio = screen.getByRole('button', { name: 'Empezar tarea' })
    act(() => abrio.focus())
    await act(async () => useAppStore.setState({ activeView: 'loading' }))
    await esperar(20)
    chunk.falla = false
    chunk.real = true
    chunk.demora = 100
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: T.reintentar })))
    await esperar(20)
    expect(document.activeElement).toBe(screen.getByRole('status'))
    expect(abrio.closest('[inert]')).not.toBeNull()
    await esperar(200)
    expect(document.querySelector('[data-capa-del-cuestionario]')!.contains(document.activeElement)).toBe(true)
    await act(async () => useAppStore.setState({ activeView: 'dashboard' }))
    await esperar(20)
    expect(abrio.closest('[inert]')).toBeNull()
    expect(document.activeElement).toBe(abrio)
  })
})

