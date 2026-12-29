// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MisMaterias } from './mis-materias'
import { usePanelDocente } from './use-panel-docente'
import { useAppStore } from '@/lib/store'
import { MATERIA_DEL_INSTITUTO, MIS_MATERIAS } from '@/lib/textos'

/** L51 (C617): en «Materias» se ve que es del instituto, y el texto de «Borrar» dice qué se va y qué queda. Datos ficticios. */
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams('seccion=materias'),
}))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'DOCENTE' } }, status: 'authenticated' }) }))
vi.mock('@/components/teacher-subject-wizard', () => ({ TeacherSubjectWizard: () => null }))
vi.mock('@/components/teacher-onboarding-modal', () => ({ TeacherOnboardingModal: () => null }))
vi.mock('@/components/docente/subir-programa', () => ({ SubirPrograma: () => null }))
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: () => null }))

const base = { units: [{ id: 'u1', name: 'Números', topics: [] }], pedagogyProfile: { area: 'matematica' }, created_at: '2026-11-01T00:00:00Z', nivel: 'Superior', grado: '1er año' }
const materias = [
  { ...base, id: 7, subject_name: 'Didáctica del instituto', delInstituto: true, grado: null },
  { ...base, id: 8, subject_name: 'Física propia' },
]

beforeEach(() => {
  useAppStore.setState({ teacherPrograms: [], teacherProgramFilters: { name: '', level: '', degree: '', mode: '', createdAfter: '' }, teacherSection: 'materias', materiasDelDocente: null })
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const u = String(url)
    const cuerpo = u.startsWith('/api/teacher/programs?') ? { programs: materias } : u.endsWith('/contenido') ? { tareas: 2, grupos: 1, alumnos: 6, modalidad: 'curso', deCurso: true } : { quizzes: [], tareas: [] }
    return new Response(JSON.stringify(cuerpo))
  }))
})
afterEach(async () => {
  cleanup()
  vi.unstubAllGlobals()
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
})

function Pantalla() {
  return <MisMaterias panel={usePanelDocente()} />
}

const tarjeta = (id: number) => document.querySelector(`[data-materia-id="${id}"]`) as HTMLElement

describe('Mis materias · la del instituto', () => {
  it('la tarjeta lleva el chip; la propia, no', async () => {
    render(<Pantalla />)
    await screen.findByText('Física propia')
    expect(tarjeta(7).textContent).toContain(MATERIA_DEL_INSTITUTO.chip)
    expect(tarjeta(8).textContent).not.toContain(MATERIA_DEL_INSTITUTO.chip)
  })
  it('sin año no queda el separador colgando; con año, van los dos', async () => {
    render(<Pantalla />)
    await screen.findByText('Física propia')
    const renglon = (id: number) => [...tarjeta(id).querySelectorAll('p')].map((p) => p.textContent?.trim()).find((t) => t?.startsWith('Superior'))
    expect(renglon(7)).toBe('Superior')
    expect(renglon(8)).toBe('Superior · 1er año')
  })
  it.each([
    ['la del instituto lo explica', 'Didáctica del instituto', true],
    ['una personal, no', 'Física propia', false],
  ])('en el detalle, %s', async (_caso, materia, esta) => {
    render(<Pantalla />)
    await screen.findByText('Física propia')
    fireEvent.click(screen.getByRole('button', { name: MIS_MATERIAS.verDetalle(materia) }))
    const dialogo = await screen.findByRole('dialog')
    expect(dialogo.textContent!.includes(MATERIA_DEL_INSTITUTO.noSeEdita)).toBe(esta)
    expect(dialogo.textContent!.includes(MATERIA_DEL_INSTITUTO.chip)).toBe(esta)
  })
  // Pasado el piloto ya no lleva `delInstituto`: lo que queda lo dice la cuenta del servidor.
  it('al borrarla, dice que se van tareas y grupo, y que el curso y su link quedan', async () => {
    render(<Pantalla />)
    await screen.findByText('Física propia')
    fireEvent.click(screen.getByRole('button', { name: MIS_MATERIAS.eliminar('Física propia') }))
    const dialogo = await screen.findByRole('alertdialog')
    const esperado = MIS_MATERIAS.borrarDialogo.detalleConContenido({ tareas: 2, grupos: 1, alumnos: 6, modalidad: 'curso', deCurso: true })
    await vi.waitFor(() => expect(dialogo.textContent).toContain(esperado))
  })
})
