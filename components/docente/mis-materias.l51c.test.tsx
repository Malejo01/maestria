// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MisMaterias } from './mis-materias'
import { usePanelDocente } from './use-panel-docente'
import { useAppStore } from '@/lib/store'
import { AREA_DE_LA_MATERIA, MIS_MATERIAS } from '@/lib/textos'

/** L51 (C616): en la materia del curso del instituto no se ofrece cambiar el área ni el carácter de las unidades. Datos ficticios. */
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
  { ...base, id: 7, subject_name: 'Didáctica del instituto', delInstituto: true },
  { ...base, id: 8, subject_name: 'Física propia' },
]

beforeEach(() => {
  useAppStore.setState({ teacherPrograms: [], teacherProgramFilters: { name: '', level: '', degree: '', mode: '', createdAfter: '' }, teacherSection: 'materias', materiasDelDocente: null })
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    new Response(JSON.stringify(String(url).startsWith('/api/teacher/programs?') ? { programs: materias } : { quizzes: [], tareas: [] })),
  ))
})
afterEach(async () => {
  cleanup()
  vi.unstubAllGlobals()
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
})

function Pantalla() {
  return <MisMaterias panel={usePanelDocente()} />
}

describe('Mis materias · detalle y área', () => {
  it.each([
    ['la del instituto no los muestra', 'Didáctica del instituto', 0],
    ['una personal, sí', 'Física propia', 1],
  ])('%s', async (_caso, materia, cuantos) => {
    render(<Pantalla />)
    await screen.findByText('Física propia')
    fireEvent.click(screen.getByRole('button', { name: MIS_MATERIAS.verDetalle(materia) }))
    await screen.findByRole('dialog')
    expect(screen.queryAllByRole('button', { name: AREA_DE_LA_MATERIA.cambiarArea })).toHaveLength(cuantos)
    expect(document.querySelectorAll('[data-caracter]')).toHaveLength(cuantos)
  })
})
