// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { MisAulas, type AulasIniciales } from './mis-aulas'
import { olvidarLecturas } from '@/lib/pedir-json'
import { claveDePendiente } from '@/lib/guardado-pendiente'
import { MIS_TAREAS_ALUMNO as T } from '@/lib/textos'

/** EQD3.1 · Mis tareas sin conexión: dice que hay una entrega guardada, y se carga sola cuando vuelve la red. */
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'unauthenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(''), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))

const aula = { id: 1, status: 'open', subjectName: 'Matemática de Prueba', teacherProgramId: 1, units: [], unidadesDePractica: [], programaPendiente: false, assignments: [] }
let haySenal = false
const pedidos: string[] = []
const lecturas = () => pedidos.filter((u) => u.includes('/api/student/classrooms')).length

let corrida = 0
let quien = ''
const inicial = (): AulasIniciales => ({ classrooms: [], viewer: { id: quien, isGuest: true, displayName: 'Sofi de Prueba' } })
const guardar = (duenio: string, id: string, assignmentId: number | null = 30) =>
  localStorage.setItem(claveDePendiente(duenio, id), JSON.stringify({ clientAttemptId: id, cuerpo: { clientAttemptId: id, duenio, assignmentId }, creadoEl: '2026-12-27T15:00:00.000Z' }))
async function volveLaSenal() {
  // Los efectos pendientes (quien escucha «volvió la conexión») corren antes del evento.
  await act(async () => {})
  await act(async () => {
    haySenal = true
    window.dispatchEvent(new Event('online'))
  })
}

beforeEach(() => {
  olvidarLecturas()
  localStorage.clear()
  haySenal = false
  pedidos.length = 0
  quien = `alumna-${++corrida}`
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: unknown) => {
      pedidos.push(String(url))
      if (!haySenal) throw new TypeError('Failed to fetch')
      const cuerpo = String(url).includes('/api/student/classrooms') ? { classrooms: [aula], viewer: inicial().viewer } : {}
      return new Response(JSON.stringify(cuerpo), { status: 200 })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('MisAulas · sin conexión (EQD3.1)', () => {
  it('sin lista y con una entrega guardada, lo dice', async () => {
    guardar(quien, 'intento-1')
    render(<MisAulas inicial={inicial()} />)
    await waitFor(() => expect(screen.getByText(T.entregaGuardada(1), { selector: '[data-entrega-guardada]' })).toBeTruthy())
  })

  it('si lo que falta es volver a entrar, no habla de internet', async () => {
    localStorage.setItem(
      claveDePendiente(quien, 'intento-5'),
      JSON.stringify({ clientAttemptId: 'intento-5', cuerpo: { clientAttemptId: 'intento-5', duenio: quien, assignmentId: 30 }, creadoEl: new Date().toISOString(), sinSesion: true }),
    )
    render(<MisAulas inicial={inicial()} />)
    await waitFor(() => expect(document.querySelector('[data-entrega-guardada]')?.textContent).toBe(T.entregaSinSesion(1)))
  })

  it('no cuenta las de otra persona ni la práctica suelta', async () => {
    guardar('otra-persona', 'intento-2')
    guardar(quien, 'intento-3', null)
    render(<MisAulas inicial={inicial()} />)
    await waitFor(() => expect(screen.getByRole('button', { name: /reintentar/i })).toBeTruthy())
    expect(document.querySelector('[data-entrega-guardada]')).toBeNull()
  })

  it('cuando vuelve la red, la lista se carga sola, una sola vez por vuelta', async () => {
    render(<MisAulas inicial={inicial()} />)
    await waitFor(() => expect(screen.getByRole('button', { name: /reintentar/i })).toBeTruthy())
    const antes = lecturas()
    await volveLaSenal()
    await waitFor(() => expect(screen.queryByRole('button', { name: /reintentar/i })).toBeNull())
    await waitFor(() => expect(screen.getAllByText('Matemática de Prueba').length).toBeGreaterThan(0))
    expect(lecturas()).toBe(antes + 1)
    // Con la lista a la vista, otro aviso de conexión no vuelve a pedirla.
    await volveLaSenal()
    expect(lecturas()).toBe(antes + 1)
  })

  it('al mandarse la entrega se vuelve a leer la lista y el aviso se va', async () => {
    guardar(quien, 'intento-4')
    render(<MisAulas inicial={inicial()} />)
    await waitFor(() => expect(document.querySelector('[data-entrega-guardada]')).toBeTruthy())
    await volveLaSenal()
    await waitFor(() => expect(localStorage.getItem(claveDePendiente(quien, 'intento-4'))).toBeNull())
    await waitFor(() => expect(document.querySelector('[data-entrega-guardada]')).toBeNull())
    expect(screen.getAllByText('Matemática de Prueba').length).toBeGreaterThan(0)
  })
})
