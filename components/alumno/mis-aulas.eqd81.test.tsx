// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MisAulas, type AulasIniciales } from './mis-aulas'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import { olvidarLecturas } from '@/lib/pedir-json'
import { CUENTA, MIS_TAREAS_ALUMNO as T } from '@/lib/textos'
import type { StudentAssignment, StudentClassroom } from '@/lib/types'

/** EQD8.1 · Un link a una tarea que no está en la lista lo dice, y solo con la lista bien cargada. */
const url = { valor: '' }
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'unauthenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.valor), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))

const tarea = { id: 1, title: 'Tarea 1', questionCount: 5, state: 'programada', dueAt: null, opensAt: '2027-03-01T00:00:00.000Z', attemptsUsed: 0, maxAttempts: 1, bestScore: null, createdAt: '2026-10-01T12:00:00.000Z' } as unknown as StudentAssignment
/** Lo que contesta la relectura: la misma lista, o con la tarea recién mandada. */
const servidor = (mas: StudentAssignment[] = []) => {
  const lecturas = vi.fn()
  vi.stubGlobal('fetch', vi.fn(async (u: unknown) => {
    if (!String(u).includes('/classrooms')) return Response.json({})
    lecturas()
    return Response.json({ ...inicial, classrooms: [{ ...inicial.classrooms[0], assignments: [tarea, ...mas] }] })
  }))
  return lecturas
}
const inicial = {
  viewer: { id: 'alumna-1', isGuest: false, displayName: 'Sofi' },
  classrooms: [{ id: 1, status: 'open', subjectName: 'M', teacherName: 'I', teacherProgramId: 1, units: [], unidadesDePractica: [], programaPendiente: false, joinedAt: '2026-10-01T00:00:00.000Z', assignments: [tarea] } as unknown as StudentClassroom],
} as AulasIniciales

beforeEach(() => {
  olvidarLecturas()
  Element.prototype.scrollIntoView = vi.fn()
  servidor()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('?tarea= que no está', () => {
  it('relee una sola vez y recién ahí lo dice', async () => {
    url.valor = 'tarea=99'
    const lecturas = servidor()
    render(<MisAulas inicial={inicial} />)
    expect(screen.queryByText(T.laDelLinkNoEsta)).toBeNull()
    await vi.waitFor(() => expect(screen.getAllByText(T.laDelLinkNoEsta)).toHaveLength(2))
    await vaciarPromesas()
    expect(lecturas).toHaveBeenCalledTimes(1)
  })
  it('si al releer está (recién mandada), no avisa y la destaca', async () => {
    url.valor = 'tarea=2'
    const lecturas = servidor([{ ...tarea, id: 2, title: 'Tarea 2' }])
    render(<MisAulas inicial={inicial} />)
    await vi.waitFor(() => expect(document.getElementById('tarea-2')?.hasAttribute('data-destacada')).toBe(true))
    expect(screen.queryByText(T.laDelLinkNoEsta)).toBeNull()
    expect(lecturas).toHaveBeenCalledTimes(1)
  })
  it.each(['', 'tarea=1'])('no lo dice con «%s» (también si todavía está programada)', (valor) => {
    url.valor = valor
    render(<MisAulas inicial={inicial} />)
    expect(screen.queryByText(T.laDelLinkNoEsta)).toBeNull()
  })
  it('con la carga fallida o sin señal, no', async () => {
    url.valor = 'tarea=99'
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })))
    render(<MisAulas />)
    await screen.findByRole('button', { name: /Reintentar/ })
    expect(screen.queryByText(T.laDelLinkNoEsta)).toBeNull()
    cleanup()
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    render(<MisAulas inicial={inicial} />)
    expect(screen.queryByText(T.laDelLinkNoEsta)).toBeNull()
    vi.restoreAllMocks()
  })
  it('cambiar la cuenta: el cuadro habla de la cuenta, no de la vista', () => {
    for (const c of [CUENTA.cambiar.aDocente, CUENTA.cambiar.aAlumno]) expect(`${c.titulo} ${c.detalle}`).not.toContain('vista de')
    expect(CUENTA.cambiar.confirmar).not.toContain('vista')
  })
})
