// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

vi.mock('@/lib/store', () => ({ useAppStore: (sel: (s: unknown) => unknown) => sel({ startQuiz: vi.fn(), setActiveView: vi.fn(), getUsedQuestionIds: () => [] }) }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))

import { TemasPorUnidad } from './temas-por-unidad'
import { MIS_TAREAS_ALUMNO } from '@/lib/textos'
import type { StudentClassroom } from '@/lib/types'

const T = MIS_TAREAS_ALUMNO.secciones
const u = (id: string, n: number) => ({ id, name: `Unidad ${id}`, topics: Array.from({ length: n }, (_, i) => ({ id: `${id}${i}`, name: `Tema ${id}${i}` })) })
const grupo = (units: unknown[]) => ({ id: 3, subjectName: 'M', teacherProgramId: 7, units, assignments: [] }) as unknown as StudentClassroom

afterEach(cleanup)

describe('AK2 · temas agrupados por unidad', () => {
  it('con varias unidades arranca todo cerrado: ningún «Practicar <tema>» a la vista', () => {
    render(<TemasPorUnidad classroom={grupo([u('a', 7), u('b', 7), u('c', 7)])} bloqueado={false} alCambiar={() => {}} />)
    expect(screen.getAllByRole('button')).toHaveLength(3)
    for (const b of screen.getAllByRole('button')) expect(b.getAttribute('aria-expanded')).toBe('false')
    expect(screen.getAllByRole("button", { name: new RegExp(T.cantidadDeTemas(7)) })).toHaveLength(3)
  })

  it('un clic abre la unidad (aria-expanded) y muestra sus temas; otro clic la cierra', () => {
    render(<TemasPorUnidad classroom={grupo([u('a', 2), u('b', 2)])} bloqueado={false} alCambiar={() => {}} />)
    const unidadA = screen.getByRole('button', { name: /Unidad a/ })
    fireEvent.click(unidadA)
    expect(unidadA.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('button', { name: T.practicarTemaSolo('Tema a0') })).toBeTruthy()
    expect(screen.queryByRole('button', { name: T.practicarTemaSolo('Tema b0') })).toBeNull()
    fireEvent.click(unidadA)
    expect(screen.queryByRole('button', { name: T.practicarTemaSolo('Tema a0') })).toBeNull()
  })

  it('con una sola unidad arranca abierta', () => {
    render(<TemasPorUnidad classroom={grupo([u('a', 3)])} bloqueado={false} alCambiar={() => {}} />)
    expect(screen.getByRole('button', { name: /Unidad a/ }).getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('button', { name: T.practicarTemaSolo('Tema a2') })).toBeTruthy()
  })

  it('usa sólo los temas abiertos (unidadesDePractica) y salta las unidades vacías', () => {
    const g = { ...grupo([u('a', 2), u('b', 2)]), unidadesDePractica: [u('b', 1)] } as unknown as StudentClassroom
    render(<TemasPorUnidad classroom={g} bloqueado={false} alCambiar={() => {}} />)
    expect(screen.queryByRole('button', { name: /Unidad a/ })).toBeNull()
    expect(screen.getByRole('button', { name: T.practicarTemaSolo('Tema b0') })).toBeTruthy()
  })
});
