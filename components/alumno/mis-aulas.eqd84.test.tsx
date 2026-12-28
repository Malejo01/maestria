// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { MisAulas, type AulasIniciales } from './mis-aulas'
import { Bienvenida } from '@/components/entrada/bienvenida'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import { olvidarLecturas } from '@/lib/pedir-json'
import { MIS_TAREAS_ALUMNO as T, ONBOARDING_ALUMNO as A } from '@/lib/textos'

/** EQD8.4 · El traspaso lo hace la bienvenida, por encima de Mis tareas: la lista, leída antes, se relee una vez. */
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: null }), getSession: async () => null }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('@/hooks/use-refrescar-sesion', () => ({ useRefrescarSesion: () => async () => {} }))

const viewer = { id: 'alumna-1', isGuest: false, displayName: 'Sofi' }
const grupo = { id: 1, status: 'open', subjectName: 'Matemática de Prueba', teacherName: 'Irina', teacherProgramId: 1, units: [], unidadesDePractica: [], programaPendiente: false, joinedAt: '2026-10-01T00:00:00.000Z', assignments: [] }
let lecturas: number
/** El pedido de la lista contesta «sin invitado» y el que mueve es el que llega después. */
let elPrimeroNoEncuentra: boolean
let soltar: () => void
beforeEach(() => {
  olvidarLecturas()
  lecturas = 0
  elPrimeroNoEncuentra = false
  let movido = false
  let reclamos = 0
  const enEspera = new Promise<void>((r) => { soltar = r })
  vi.stubGlobal('fetch', vi.fn(async (u: unknown) => {
    if (String(u).includes('guest/claim')) {
      // El primero que llega mueve y borra la cookie; el otro ya no encuentra invitado.
      reclamos += 1
      if (movido || (elPrimeroNoEncuentra && reclamos === 1)) return Response.json({ claimed: false, reason: 'sin_invitado' })
      movido = true
      return Response.json({ claimed: true, movedAttempts: 1, movedMemberships: 1 })
    }
    if (String(u) === '/api/student/classrooms') {
      lecturas += 1
      await enEspera
      return Response.json({ viewer, classrooms: reclamos ? [grupo] : [] })
    }
    return Response.json({})
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

const lista = (traspasoPendiente: boolean) => <MisAulas inicial={{ viewer, classrooms: [], traspasoPendiente } as unknown as AulasIniciales} />
const bienvenida = async () => {
  window.history.replaceState(null, '', '/aulas?paso=alumno-2')
  render(<Bienvenida />)
  await screen.findByText(A.traspasado, { selector: 'p:not([role])' }).catch(() => vaciarPromesas())
  await vaciarPromesas()
}

describe('la bienvenida hace el traspaso', () => {
  it.each([true, false])('primero ella y después monta la lista (pendiente: %s)', async (pendiente) => {
    await bienvenida()
    const antes = lecturas
    render(lista(pendiente))
    await vaciarPromesas()
    expect(screen.queryByText(T.sinGrupo.titulo)).toBeNull()
    await act(async () => soltar())
    await vi.waitFor(() => expect(screen.getAllByText(/Matemática de Prueba/).length).toBeGreaterThan(0))
    await vaciarPromesas()
    expect(lecturas).toBe(antes + 1)
  })
  it('con la lista ya montada y vacía, relee una vez sin decir que no hay grupo', async () => {
    // Su propio pedido ya volvió sin invitado cuando llega el aviso de la bienvenida.
    elPrimeroNoEncuentra = true
    render(lista(false))
    await vaciarPromesas()
    expect(screen.getByText(T.sinGrupo.titulo)).toBeTruthy()
    await bienvenida()
    expect(screen.queryByText(T.sinGrupo.titulo)).toBeNull()
    await act(async () => soltar())
    await vi.waitFor(() => expect(screen.getAllByText(/Matemática de Prueba/).length).toBeGreaterThan(0))
    await vaciarPromesas()
    // La de la bienvenida y una sola de la lista.
    expect(lecturas).toBe(2)
  })
})
