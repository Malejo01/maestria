// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MisAulas, type AulasIniciales } from './mis-aulas'

/** EQB40.3 · «grupo», «curso» o «materia» según quien da clases, y la sacada del curso se entera. */
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'unauthenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(''), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock('@/components/subject-content', () => ({ SubjectContent: () => null }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const grupo = (id: number, modalidadDocente?: 'curso' | 'particular') => ({
  id, name: 'G', status: 'open' as const, teacherName: 'Irina', subjectName: 'Lengua', nivel: null, grado: null,
  iconName: 'book-open' as const, colorName: 'teal' as const, teacherProgramId: 1, units: [], programaPendiente: false, assignments: [], modalidadDocente, joinedAt: '2026-11-01T00:00:00Z',
})
const dibujar = (inicial: AulasIniciales) => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(inicial), { status: 200 })))
  render(<MisAulas inicial={{ viewer: { isGuest: false, displayName: 'Caro' }, ...inicial }} />)
}

describe('MisAulas · EQB40.3', () => {
  it.each([
    ['curso', 'de tu curso.'],
    ['particular', 'de tu materia.'],
    [undefined, 'de tu grupo.'],
  ] as const)('sin tareas (%s): «practicar el temario %s»', (modalidad, fin) => {
    dibujar({ classrooms: [grupo(1, modalidad)] })
    expect(screen.getByText(`Cuando te mande una, aparece acá con la fecha. Mientras tanto podés practicar el temario ${fin}`)).toBeTruthy()
  })

  it.each([
    ['curso', 'Tu docente te sacó del curso'],
    ['particular', 'Tu docente te sacó de la materia'],
    [null, 'Tu docente te sacó del grupo'],
  ] as const)('a quien sacaron (%s) se le dice, y el código no es «de otro grupo»', (modalidad, titulo) => {
    dibujar({ classrooms: [], sacada: { modalidad } })
    expect(screen.getByRole('heading', { name: titulo })).toBeTruthy()
    expect(screen.queryByText('Todavía no estás en ningún grupo')).toBeNull()
    // EQB40.3b · No se la invita a volver a entrar sin que su docente lo sepa.
    expect(screen.getByText('Lo que hiciste quedó guardado. Si creés que es un error, hablale a tu docente.')).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Sumarme con un código' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeTruthy()
  })

  it('quien nunca estuvo en uno tampoco lee «otro grupo»', () => {
    dibujar({ classrooms: [] })
    expect(screen.getByRole('heading', { name: 'Todavía no estás en ningún grupo' })).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Sumarme con un código' })).toBeTruthy()
  })
})
