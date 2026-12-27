// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { MisAulas, type AulasIniciales } from './mis-aulas'
import { olvidarLecturas } from '@/lib/pedir-json'
import { claveDePendiente } from '@/lib/guardado-pendiente'
import { MIS_TAREAS_ALUMNO as T } from '@/lib/textos'
import type { StudentAssignment, StudentClassroom } from '@/lib/types'

/** EQD6.2 · Volver después de faltar: las cerradas aparte, y la que no hizo lo dice. */
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'unauthenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))

const tarea = (id: number, extra: Partial<StudentAssignment> = {}) =>
  ({ id, title: `Tarea ${id}`, questionCount: 5, state: 'vencida', dueAt: '2026-11-01T12:00:00.000Z', opensAt: null, attemptsUsed: 0, maxAttempts: 1, bestScore: null, createdAt: '2026-10-01T12:00:00.000Z', ...extra }) as StudentAssignment

const montar = (assignments: StudentAssignment[], grupo: Record<string, unknown> = {}) =>
  render(
    <MisAulas
      inicial={
        {
          viewer: { id: 'alumna-1', isGuest: false, displayName: 'Sofi de Prueba' },
          classrooms: [{ id: 1, status: 'open', subjectName: 'Matemática de Prueba', teacherName: 'Irina', teacherProgramId: 1, units: [], unidadesDePractica: [], programaPendiente: false, joinedAt: '2026-10-01T00:00:00.000Z', assignments, ...grupo } as unknown as StudentClassroom],
        } as AulasIniciales
      }
    />,
  )

const tarjeta = (id: number) => document.getElementById(`tarea-${id}`)!
const practicar = (id: number) => [...tarjeta(id).querySelectorAll('button')].find((b) => b.textContent?.includes(T.practicarLosMismos))

beforeEach(() => {
  olvidarLecturas()
  window.localStorage.clear()
  Element.prototype.scrollIntoView = vi.fn()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: unknown) => new Response(JSON.stringify(String(url).includes('/practica-extra') ? { disponible: true, motivo: null, restantes: 3 } : {}), { status: String(url).includes('save-result') ? 503 : 200 })),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('EQD6.2 · las cerradas van bajo su título', () => {
  it('lo que se puede hacer arriba; el título antes de la primera cerrada', () => {
    montar([tarea(1), tarea(2, { state: 'disponible', dueAt: null })])
    const titulo = screen.getByRole('heading', { level: 2, name: T.cerradas })
    const despues = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(despues(tarjeta(2), titulo)).toBe(true)
    expect(despues(titulo, tarjeta(1))).toBe(true)
  })

  it('sin cerradas no hay título', () => {
    montar([tarea(2, { state: 'disponible', dueAt: null })])
    expect(screen.queryByRole('heading', { name: T.cerradas })).toBeNull()
  })

  it('con muchas, el título queda arriba del plegado', () => {
    montar(Array.from({ length: 6 }, (_, i) => tarea(i + 1)))
    const titulo = screen.getByRole('heading', { name: T.cerradas })
    expect(titulo.closest('details')).toBeNull()
    expect(document.querySelectorAll('details[data-cerradas] li')).toHaveLength(6)
  })
})

describe('EQD6.2 · la que no hizo', () => {
  it('dice que no la entregó y ofrece practicar sus temas', async () => {
    montar([tarea(1)])
    expect(tarjeta(1).textContent).toContain(T.noLaEntregaste)
    await vi.waitFor(() => expect(practicar(1)).toBeTruthy())
  })

  it('la que hizo no dice nada', () => {
    montar([tarea(1, { attemptsUsed: 1 })])
    expect(tarjeta(1).textContent).not.toContain(T.noLaEntregaste)
  })

  it('a quien se sumó después del vencimiento no se le dice', () => {
    montar([tarea(1)], { joinedAt: '2026-11-02T00:00:00.000Z' })
    expect(tarjeta(1).textContent).not.toContain(T.noLaEntregaste)
    expect(practicar(1)).toBeUndefined()
  })

  it('con la entrega guardada en el equipo, tampoco', () => {
    window.localStorage.setItem(claveDePendiente('alumna-1', 'a1'), JSON.stringify({ clientAttemptId: 'a1', cuerpo: { assignmentId: 1, clientAttemptId: 'a1' }, creadoEl: new Date().toISOString(), sinSesion: true }))
    montar([tarea(1)])
    expect(tarjeta(1).textContent).not.toContain(T.noLaEntregaste)
  })

  it('en un grupo cerrado lo dice pero no ofrece practicar', () => {
    montar([tarea(1, { state: 'cerrada', dueAt: null })], { status: 'closed' })
    expect(tarjeta(1).textContent).toContain(T.noLaEntregaste)
    expect(practicar(1)).toBeUndefined()
  })

  it('un diagnóstico dice que no lo rindió, sin práctica', () => {
    montar([tarea(1, { tipo: 'diagnostico' })])
    expect(tarjeta(1).textContent).toContain(T.diagnostico.noLoRendiste)
    expect(practicar(1)).toBeUndefined()
  })
})

describe('EQD6.2 (revisión) · la práctica de una cerrada se pide cuando la tarjeta se ve', () => {
  const pedidas = () => vi.mocked(fetch).mock.calls.filter(([u]) => String(u).includes('/practica-extra')).length
  let ver: Array<(e: { isIntersecting: boolean }[]) => void> = []
  beforeEach(() => {
    ver = []
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(avisar: (e: { isIntersecting: boolean }[]) => void) {
          ver.push(avisar)
        }
        observe() {}
        disconnect() {}
      },
    )
  })

  it('sin verse no sale ningún pedido; al verse, el suyo', async () => {
    montar(Array.from({ length: 6 }, (_, i) => tarea(i + 1)))
    await vi.waitFor(() => expect(ver.length).toBeGreaterThanOrEqual(6))
    expect(pedidas()).toBe(0)
    act(() => ver[0]([{ isIntersecting: true }]))
    await vi.waitFor(() => expect(pedidas()).toBe(1))
  })
})
