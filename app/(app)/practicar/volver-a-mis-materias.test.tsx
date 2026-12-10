// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { useSession } from 'next-auth/react'

const push = vi.hoisted(() => vi.fn())
const props = vi.hoisted(() => ({ ultimas: null as null | { onCancel?: () => void; volverTexto?: string } }))
vi.mock('next-auth/react', () => ({ useSession: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), startQuizPreview: vi.fn() }) }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('@/components/curriculum-selector', () => ({
  CurriculumSelector: (p: { onCancel?: () => void; volverTexto?: string }) => {
    props.ultimas = p
    return null
  },
}))
vi.mock('@/components/loading-screen', () => ({ LoadingScreen: () => null }))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))

import { PracticarCliente } from './practicar-cliente'

afterEach(() => {
  cleanup()
  push.mockReset()
})
const conSesion = () => vi.mocked(useSession).mockReturnValue({ data: { user: { role: 'ALUMNO' } }, status: 'authenticated', update: vi.fn() } as never)

describe('BK7 · /practicar del alumno sin grupo y con materias', () => {
  it('dice «Volver a Mis materias» y lleva a /autodidacta', () => {
    conSesion()
    render(<PracticarCliente inicial={{ classrooms: [], autodidactaDisponible: true, sinGrupoConMaterias: true }} />)
    expect(props.ultimas?.volverTexto).toBe('Volver a Mis materias')
    props.ultimas?.onCancel?.()
    expect(push).toHaveBeenCalledWith('/autodidacta')
  })
  it('con grupos: el «Volver» de siempre', () => {
    conSesion()
    render(<PracticarCliente inicial={{ classrooms: [], autodidactaDisponible: true }} />)
    expect(props.ultimas?.volverTexto).toBeUndefined()
    props.ultimas?.onCancel?.()
    expect(push).toHaveBeenCalledWith('/')
  })
})
