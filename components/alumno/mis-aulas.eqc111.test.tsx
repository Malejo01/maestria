// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MisAulas } from './mis-aulas'
import { colaDeGuardadoPara } from '@/hooks/use-pendientes-de-guardado'
import { claveDePendiente } from '@/lib/guardado-pendiente'
import { ENTREGA_SIN_GUARDAR as T } from '@/lib/textos'

/** EQC11.1 · De punta a punta con la cola real: queda pendiente, 403 de fondo, Mis tareas lo dice, «Entendido», y no vuelve. */
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(''), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock('@/components/subject-content', () => ({ SubjectContent: () => null }))

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  localStorage.clear()
  sessionStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    url === '/api/quiz/save-result'
      ? new Response('{"error":"Vencida"}', { status: 403 })
      : new Response(JSON.stringify({ classrooms: [], preguntas: [], viewer: { id: 'u-ana', isGuest: false, displayName: 'Ana' } }))))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const pendiente = (id: string, titulo?: string) =>
  localStorage.setItem(
    claveDePendiente('u-ana', id),
    // jueves 24/12 a las 21:40 en Argentina
    JSON.stringify({ clientAttemptId: id, cuerpo: { assignmentId: 7, subject: 'Matemática' }, creadoEl: '2026-12-25T00:40:00Z', ...(titulo ? { titulo } : {}) }),
  )
const frase = 'Tu entrega de «Fracciones» no se guardó: la tarea ya venció. La terminaste el jueves 24/12 a las 21:40. Contale a tu docente.'

describe('MisAulas · EQC11.1', () => {
  it('lo dice una vez, se va con «Entendido» y no vuelve al recargar', async () => {
    pendiente('c1', 'Fracciones')
    const pantalla = render(<MisAulas />)
    await act(async () => colaDeGuardadoPara('u-ana').reintentarTodos())
    const aviso = await screen.findByRole('region', { name: T.region })
    expect(aviso.textContent).toContain(frase)
    expect([...document.querySelectorAll('[data-anuncio]')].filter((n) => n.textContent === frase)).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${T.entendido}`) }))
    expect(screen.queryByRole('region', { name: T.region })).toBeNull()
    expect(document.activeElement?.tagName).toBe('H1')
    pantalla.unmount()
    render(<MisAulas />)
    await waitFor(() => expect(document.getElementById('join-code')).not.toBeNull())
    expect(screen.queryByRole('region', { name: T.region })).toBeNull()
  })

  it('con dos, «Entendido» saca uno y el foco pasa al que queda; sin título se entiende igual', async () => {
    pendiente('c1', 'Fracciones')
    pendiente('c2')
    render(<MisAulas />)
    await act(async () => colaDeGuardadoPara('u-ana').reintentarTodos())
    await waitFor(() => expect(screen.getAllByRole('button', { name: new RegExp(`^${T.entendido}`) })).toHaveLength(2))
    expect(screen.getByRole('region', { name: T.region }).textContent).toContain('Tu entrega de una tarea de Matemática no se guardó')
    fireEvent.click(screen.getAllByRole('button', { name: new RegExp(`^${T.entendido}`) })[0])
    const queda = screen.getByRole('button', { name: new RegExp(`^${T.entendido}`) })
    await waitFor(() => expect(document.activeElement).toBe(queda))
  })
})

describe('MisAulas · EQC11.1 · otra pestaña', () => {
  it('si ahí se guardó, el aviso a la vista se va', async () => {
    pendiente('c1', 'Fracciones')
    render(<MisAulas />)
    await act(async () => colaDeGuardadoPara('u-ana').reintentarTodos())
    await screen.findByRole('region', { name: T.region })
    localStorage.removeItem('maestria:rechazado:u-ana')
    act(() => void window.dispatchEvent(new Event('storage')))
    expect(screen.queryByRole('region', { name: T.region })).toBeNull()
    expect([...document.querySelectorAll('[data-anuncio]')].some((n) => n.textContent === frase)).toBe(false)
  })
})
