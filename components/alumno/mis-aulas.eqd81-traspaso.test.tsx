// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MisAulas, type AulasIniciales } from './mis-aulas'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import { olvidarLecturas } from '@/lib/pedir-json'

/** EQD8.1 (revisión) · El traspaso ya lo hizo otro pedido (la bienvenida cortada a los 8 s): la lista se relee una vez. */
const toast = vi.fn()
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))

const viewer = { id: 'alumna-1', isGuest: false, displayName: 'Sofi' }
const grupo = { id: 1, status: 'open', subjectName: 'Matemática de Prueba', teacherName: 'Irina', teacherProgramId: 1, units: [], unidadesDePractica: [], programaPendiente: false, joinedAt: '2026-10-01T00:00:00.000Z', assignments: [] }
let lecturas: number
function servidor(claim: object) {
  lecturas = 0
  vi.stubGlobal('fetch', vi.fn(async (u: unknown) => {
    if (String(u).includes('guest/claim')) return Response.json(claim)
    if (String(u) === '/api/student/classrooms') {
      lecturas += 1
      return Response.json({ viewer, classrooms: [grupo] })
    }
    return Response.json({})
  }))
}
const montar = () => render(<MisAulas inicial={{ viewer, classrooms: [], traspasoPendiente: true } as unknown as AulasIniciales} />)
beforeEach(() => {
  olvidarLecturas()
  toast.mockClear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('el reintento desde Mis tareas', () => {
  it.each([{ claimed: false, reason: 'ya_reclamado' }, { claimed: true, movedAttempts: 0, movedMemberships: 0 }])('con %o relee una vez y no festeja', async (claim) => {
    servidor(claim)
    montar()
    await vi.waitFor(() => expect(screen.getAllByText(/Matemática de Prueba/).length).toBeGreaterThan(0))
    await vaciarPromesas()
    expect(lecturas).toBe(1)
    expect(toast).not.toHaveBeenCalled()
  })
  it('sin invitado no relee', async () => {
    servidor({ claimed: false, reason: 'sin_invitado' })
    montar()
    await vaciarPromesas()
    expect(lecturas).toBe(0)
  })
})
