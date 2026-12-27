// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { useSession } from 'next-auth/react'

/**
 * C433 · A 768 y 1024, «Preparar un examen», «Volver a Mis tareas» y «¿Qué nivel querés trabajar?»
 * van en el mismo contenedor de ancho. Con el selector de verdad, no con un doble.
 */
vi.mock('next-auth/react', () => ({ useSession: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), startQuizPreview: vi.fn() }) }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))

import { PracticarCliente } from './practicar-cliente'
import { AUTODIDACTA, ELEGIR_NIVEL_Y_MATERIA, PRACTICAR_DOCENTE } from '@/lib/textos'

afterEach(cleanup)

/** Las clases de ancho del contenedor más cercano (con sus variantes: un `md:max-w-*` suelto también cuenta). */
function ancho(el: Element): string {
  const caja = el.closest('[class*="max-w-"]')
  return (caja?.className ?? '')
    .split(/\s+/)
    .filter((c) => /(^|:)(max-w-|mx-|px-|w-)/.test(c))
    .sort()
    .join(' ')
}

describe('/practicar · el mismo ancho en tableta (C433)', () => {
  it('«Preparar un examen», «Volver a Mis tareas» y «¿Qué nivel…?» comparten el contenedor', () => {
    vi.mocked(useSession).mockReturnValue({ data: { user: { role: 'ALUMNO' } }, status: 'authenticated', update: vi.fn() } as never)
    render(<PracticarCliente inicial={{ classrooms: [], autodidactaDisponible: true }} />)

    const anchos = [
      screen.getByText(AUTODIDACTA.entradaPracticar.titulo),
      screen.getByRole('button', { name: PRACTICAR_DOCENTE.volverAlumno }),
      screen.getByRole('heading', { name: ELEGIR_NIVEL_Y_MATERIA.queNivel }),
    ].map(ancho)

    expect(anchos).toEqual(Array(3).fill('max-w-2xl mx-auto px-4'))
  })
})
