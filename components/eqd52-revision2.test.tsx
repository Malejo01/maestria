// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
import { MisAulas } from '@/components/alumno/mis-aulas'
import { ProgresoPorTema } from '@/components/alumno/progreso/progreso-por-tema'
import { AvisoSesionVencida } from '@/components/sistema/aviso-sesion-vencida'
import { habiaAlguien, recordarQueHayAlguien, EVENTO_SESION_VENCIDA } from '@/lib/sesion-vencida'
import { SESION_VENCIDA as T } from '@/lib/textos'
import { dejarPasar } from '../tests/lib/turnos'

afterEach(async () => {
  cleanup()
  recordarQueHayAlguien(false)
  delete document.documentElement.dataset.invitadoSinGrupo
  await new Promise<void>((r) => setTimeout(r, 0))
  vi.unstubAllGlobals()
})

const responder = (aulas: unknown) =>
  vi.stubGlobal('fetch', vi.fn(async (url: unknown) => new Response(JSON.stringify(String(url).includes('classrooms') ? aulas : { temas: [] }), { status: 200 })))
const viewer = { id: 'guest_1', isGuest: true, displayName: 'Ana' }

describe('EQD5.2 revisión 2 · quién lee qué con la sesión vencida', () => {
  it('a la invitada sin grupo se le dice algo que sirve a todas', () => {
    document.documentElement.dataset.invitadoSinGrupo = ''
    render(<AvisoSesionVencida esInvitado />)
    act(() => void window.dispatchEvent(new Event(EVENTO_SESION_VENCIDA)))
    expect(screen.getByRole('alert').textContent).toContain(T.detalleInvitadoSinGrupo)
    expect(screen.getByRole('alert').textContent).not.toMatch(/instituto|docente/)
  })

  it.each([
    ['sin grupos y con alguien: se marca', { classrooms: [], viewer }, ''],
    ['lista vacía porque venció: no se sabe nada', { classrooms: [] }, undefined],
  ])('%s', async (_n, aulas, esperado) => {
    responder(aulas)
    render(<ProgresoPorTema invitado />)
    await screen.findByRole('link')
    expect(document.documentElement.dataset.invitadoSinGrupo).toBe(esperado)
  })

  it('Mis tareas recuerda que había alguien apenas recibe un viewer', async () => {
    responder({ classrooms: [], viewer })
    render(<MisAulas />)
    await vi.waitFor(() => expect(habiaAlguien()).toBe(true))
  })

  it('una visita que relee no es una sesión vencida', async () => {
    responder({ classrooms: [] })
    render(<MisAulas />)
    await act(async () => void (await dejarPasar(20)))
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
      await dejarPasar(20)
    })
    expect(screen.queryByText(T.sinGrupos)).toBeNull()
  })
})
