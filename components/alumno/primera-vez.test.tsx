// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PrimeraVez } from './primera-vez'
import { useAppStore } from '@/lib/store'
import { debeMostrarPrimeraVez } from '@/lib/primera-vez'
import { PRIMERA_VEZ as T } from '@/lib/textos'
import { dejarPasar } from '@/tests/lib/turnos'

beforeEach(() => window.localStorage.clear())
afterEach(async () => {
  cleanup()
  // Radix programa un timer al cerrar un diálogo: se le da un turno para que corra antes del teardown (LS8).
  if (!vi.isFakeTimers()) await new Promise<void>((resolver) => setTimeout(resolver, 0))
})

describe('AZ1 · primera vez del alumno', () => {
  it('muestra el primer paso con «Saltear» siempre a la vista', () => {
    render(<PrimeraVez usuarioId="u1" />)
    expect(screen.getByText(T.pasos[0].titulo)).toBeTruthy()
    expect(screen.getByRole('button', { name: T.saltear })).toBeTruthy()
  })

  it('recorre los tres pasos y no vuelve', async () => {
    const { unmount } = render(<PrimeraVez usuarioId="u1" />)
    fireEvent.click(screen.getByRole('button', { name: T.siguiente }))
    expect(await screen.findByText(T.pasos[1].titulo)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: T.siguiente }))
    fireEvent.click(await screen.findByRole('button', { name: T.empezar }))
    unmount()
    render(<PrimeraVez usuarioId="u1" />)
    expect(screen.queryByText(T.pasos[0].titulo)).toBeNull()
  })

  it('al saltear no vuelve, pero otro usuario sí lo ve', () => {
    const { unmount } = render(<PrimeraVez usuarioId="u1" />)
    fireEvent.click(screen.getByRole('button', { name: T.saltear }))
    unmount()
    render(<PrimeraVez usuarioId="u1" />)
    expect(screen.queryByText(T.pasos[0].titulo)).toBeNull()
    cleanup()
    render(<PrimeraVez usuarioId="u2" />)
    expect(screen.getByText(T.pasos[0].titulo)).toBeTruthy()
  })

  it('Escape cierra y no vuelve', async () => {
    const { unmount } = render(<PrimeraVez usuarioId="u3" />)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    unmount()
    render(<PrimeraVez usuarioId="u3" />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('un clic afuera no cuenta como saltear', () => {
    render(<PrimeraVez usuarioId="u4" />)
    fireEvent.pointerDown(document.body)
    fireEvent.click(document.body)
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(window.localStorage.length).toBe(0)
  })

  it('el nombre del diálogo es fijo en los tres pasos', async () => {
    render(<PrimeraVez usuarioId="u5" />)
    expect(screen.getByRole('dialog', { name: T.titulo })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: T.siguiente }))
    expect(screen.getByRole('dialog', { name: T.titulo })).toBeTruthy()
  })
})

describe('LS10 · el primer paso según quién entra', () => {
  it('el invitado no lee «practicar solo»: lee «los temas de tu profe»', () => {
    render(<PrimeraVez usuarioId="g1" invitado />)
    expect(screen.getByText(/También podés practicar los temas de tu profe\./)).toBeTruthy()
    expect(screen.queryByText(/practicar solo/)).toBeNull()
  })

  it('el alumno con cuenta sigue leyendo «practicar solo»', () => {
    render(<PrimeraVez usuarioId="u2" />)
    expect(screen.getByText(/También podés practicar solo\./)).toBeTruthy()
  })
})

describe('BK7 · primera vez del alumno sin grupo', () => {
  it('el paso 1 habla del plan para el examen y se saltea el de «Mis tareas»', async () => {
    render(<PrimeraVez usuarioId="u2" sinGrupo />)
    expect(screen.getByText(/armás tu plan para el examen/)).toBeTruthy()
    expect(screen.getByText('Paso 1 de 2')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: T.siguiente }))
    expect(await screen.findByText(T.pasos[2].titulo)).toBeTruthy()
  })
})

describe('EQC2.2 · con un cuestionario abierto la guía no se muestra', () => {
  const vista = (activeView: 'dashboard' | 'loading' | 'quiz' | 'results') => act(() => useAppStore.setState({ activeView }))
  const turno = () => act(async () => void (await dejarPasar(10)))
  afterEach(() => vista('dashboard'))

  it.each(['loading', 'quiz', 'results'] as const)('no se abre (%s), no queda vista y aparece al volver', async (abierta) => {
    vista(abierta)
    render(<PrimeraVez usuarioId="u5" />)
    expect(screen.queryByRole('dialog')).toBeNull()
    vista('dashboard')
    expect(screen.getByText(T.pasos[0].titulo)).toBeTruthy()
  })

  it('si ya estaba abierta se cierra, sin dejar la página sin toques ni robarle el foco a la capa', async () => {
    render(
      <>
        <button type="button">en la capa</button>
        <PrimeraVez usuarioId="u6" />
      </>,
    )
    await turno()
    const enLaCapa = screen.getByText('en la capa')
    await act(async () => {
      useAppStore.setState({ activeView: 'quiz' })
    })
    act(() => enLaCapa.focus())
    await turno()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.body.style.pointerEvents).not.toBe('none')
    expect(document.activeElement).toBe(enLaCapa)
    expect(debeMostrarPrimeraVez(window.localStorage, 'u6')).toBe(true)
    vista('dashboard')
    expect(screen.getByText(T.pasos[0].titulo)).toBeTruthy()
  })
})

describe('EQF8 · el invitado que llega con una tarea para hacer', () => {
  it('va directo: no ve los pasos, ni ahora ni después de hacerla', () => {
    const { unmount } = render(<PrimeraVez usuarioId="i1" invitado conTarea />)
    expect(screen.queryByRole('dialog')).toBeNull()
    unmount()
    render(<PrimeraVez usuarioId="i1" invitado />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('sin tarea, o con cuenta, los pasos siguen', () => {
    const { unmount } = render(<PrimeraVez usuarioId="i2" invitado />)
    expect(screen.getByRole('dialog')).toBeTruthy()
    unmount()
    render(<PrimeraVez usuarioId="u2" conTarea />)
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})
