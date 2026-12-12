// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { MisAulas } from './mis-aulas'
import { TRASPASO_DE_INVITADO } from '@/lib/textos'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

/** BD5 · El cartel «Progreso recuperado» solo si el claim pasó algo de verdad. Datos ficticios. */
const toast = vi.hoisted(() => vi.fn())
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(''), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock('@/components/subject-content', () => ({ SubjectContent: () => null }))

let claim: Record<string, unknown>
let llamadasAlClaim: number
let claimOk: boolean

beforeEach(() => {
  toast.mockClear()
  llamadasAlClaim = 0
  claimOk = true
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (String(url).includes('/guest/claim')) {
        llamadasAlClaim++
        return { ok: claimOk, status: claimOk ? 200 : 500, json: async () => claim }
      }
      return { ok: true, status: 200, json: async () => ({ classrooms: [], viewer: { isGuest: false, displayName: 'Sofía de Prueba' } }) }
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const esElCartel = (llamada: unknown[]) => (llamada[0] as { title?: string }).title === TRASPASO_DE_INVITADO.titulo

describe('MisAulas · cartel de progreso recuperado (BD5)', () => {
  it('sin invitado o con invitado vacío: no hay cartel', async () => {
    claim = { claimed: true, movedAttempts: 0, movedMemberships: 0 }
    render(<MisAulas />)
    await waitFor(() => expect(llamadasAlClaim).toBe(1))
    // Se vacían las promesas pendientes: comprueba que NO sale ningún cartel.
    await vaciarPromesas()
    expect(toast.mock.calls.some(esElCartel)).toBe(false)
  })

  it('LS144 · un 500 del claim no es un traspaso: aunque el cuerpo parezca uno, no hay cartel', async () => {
    claimOk = false
    claim = { claimed: true, movedAttempts: 3, movedMemberships: 1 }
    render(<MisAulas />)
    await waitFor(() => expect(llamadasAlClaim).toBe(1))
    await act(async () => {
      await vaciarPromesas()
    })
    expect(toast.mock.calls.some(esElCartel)).toBe(false)
  })

  it('con 3 intentos pasados: el cartel sale una sola vez', async () => {
    claim = { claimed: true, movedAttempts: 3, movedMemberships: 1 }
    render(<MisAulas />)
    await waitFor(() => expect(toast.mock.calls.filter(esElCartel)).toHaveLength(1))
    // Se vacían las promesas pendientes: comprueba que NO sale un segundo cartel.
    await vaciarPromesas()
    expect(toast.mock.calls.filter(esElCartel)).toHaveLength(1)
    expect(llamadasAlClaim).toBe(1)
  })
})

describe('LS10 · la bajada de «Practicar sin nota»', () => {
  it('es la misma que en /practicar', async () => {
    const aula = { id: 3, status: 'open', subjectName: 'Matemática', teacherProgramId: 7, units: [], programaPendiente: false, assignments: [] }
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ classrooms: [aula], viewer: { isGuest: false, displayName: 'Sofía de Prueba' } }) })))
    const { findByText } = render(<MisAulas inicial={{ classrooms: [aula] as never, viewer: { isGuest: false, displayName: 'Sofía de Prueba' } }} />)
    expect(await findByText('Elegí un tema para practicar. Un clic y empezás, sin nota.')).toBeTruthy()
  })
})

describe('LS25 · sin grupo pero con materias del modo examen', () => {
  const viewer = { isGuest: false, displayName: 'Agus de Prueba' }
  it('con materias: el aviso lleva a /autodidacta y el vacío sigue debajo', async () => {
    const { findByText, container } = render(<MisAulas inicial={{ classrooms: [], viewer, tieneMaterias: true }} />)
    expect(await findByText('Tus materias para el examen están en Mis materias')).toBeTruthy()
    expect(container.querySelector('a[href="/autodidacta"]')).toBeTruthy()
    expect(await findByText('Todavía no estás en ningún grupo')).toBeTruthy()
  })
  it('sin materias: todo como siempre, sin aviso', async () => {
    const { findByText, queryByText } = render(<MisAulas inicial={{ classrooms: [], viewer, tieneMaterias: false }} />)
    expect(await findByText('Todavía no estás en ningún grupo')).toBeTruthy()
    expect(queryByText('Tus materias para el examen están en Mis materias')).toBeNull()
  })
})

describe('LS37 · «Te invitó …» una sola vez por docente', () => {
  const viewer = { isGuest: false, displayName: 'Valen de Prueba' }
  const aula = (id: number, materia: string, docente: string) => ({ id, status: 'open', subjectName: materia, teacherName: docente, teacherProgramId: id, units: [], programaPendiente: false, assignments: [] })

  it('con tres materias de la misma profe, sale una vez; otra profe, la suya', async () => {
    const aulas = [aula(1, 'Lengua', 'Ana Gómez'), aula(2, 'Matemática', 'Ana Gómez'), aula(3, 'Historia', 'Beto Ruiz'), aula(4, 'Geografía', 'Ana Gómez')]
    // La lectura del navegador devuelve lo mismo que trajo el servidor (el stub del `beforeEach` devolvería «sin grupos»).
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ classrooms: aulas, viewer }) })))
    const { findAllByText } = render(<MisAulas inicial={{ classrooms: aulas as never, viewer }} />)
    expect(await findAllByText('Te invitó Ana Gómez')).toHaveLength(1)
    expect(await findAllByText('Te invitó Beto Ruiz')).toHaveLength(1)
  })
})
