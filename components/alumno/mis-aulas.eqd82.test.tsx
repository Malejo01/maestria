// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MisAulas } from './mis-aulas'
import { MIS_TAREAS_ALUMNO as T, VISTA_PREVIA_SIN_TAREAS as V } from '@/lib/textos'

/** EQD8.2 · En la vista previa de la docente, «Mis tareas» vacía dice dónde se mira una tarea como la ve el alumno. */
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(''), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock('@/components/subject-content', () => ({ SubjectContent: () => null }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const dibujar = (vistaPrevia: boolean) => {
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
  render(<MisAulas vistaPrevia={vistaPrevia} inicial={{ classrooms: [], viewer: { id: 'doc', isGuest: false, displayName: 'Profe' }, leidoEl: '2026-12-27T12:00:00Z' }} />)
}

describe('MisAulas en vista previa', () => {
  it('explica dónde mirarla y lleva a las tareas, sin el vacío del alumno', () => {
    dibujar(true)
    expect(screen.getByRole('heading', { name: V.titulo })).toBeTruthy()
    expect(screen.getByText(V.detalle)).toBeTruthy()
    expect(screen.getByRole('link', { name: V.accion }).getAttribute('href')).toBe('/teacher?seccion=tareas')
    expect(screen.queryByText(T.sinGrupo.titulo)).toBeNull()
  })

  it('a un alumno le sigue saliendo el suyo', () => {
    dibujar(false)
    expect(screen.queryByText(V.titulo)).toBeNull()
    expect(screen.getByText(T.sinGrupo.titulo)).toBeTruthy()
  })
})
