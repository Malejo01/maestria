// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
// EQB7.5: el borrador local toma el id de la sesión.
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MisMaterias } from './mis-materias'
import { MIS_MATERIAS, WIZARD_TEMARIO } from '@/lib/textos'
import type { PanelDocente } from '@/components/docente/use-panel-docente'
import type { TeacherProgram } from '@/lib/types'

/**
 * Tanda AF · AF3. Al cerrar el wizard de editar (abierto con el lápiz
 * «Editar X») el foco vuelve a ese lápiz. Acá el wizard es el REAL: lo que se
 * prueba es que «Mis materias» le pasa `onCloseAutoFocus` y que llega al
 * diálogo. En su propio archivo porque el otro simula el wizard.
 */
vi.mock('@/components/teacher-onboarding-modal', () => ({ TeacherOnboardingModal: () => null }))
vi.mock('@/components/docente/subir-programa', () => ({ SubirPrograma: () => null }))
vi.mock('@/components/subject-content', () => ({ SubjectContent: () => null }))
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: () => null }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))

class RO { observe() {} unobserve() {} disconnect() {} }
vi.stubGlobal('ResizeObserver', RO)
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {}
if (!Element.prototype.hasPointerCapture) Element.prototype.hasPointerCapture = () => false

afterEach(async () => {
  cleanup()
  // Radix programa un timer al cerrar un diálogo: se le da un turno para que corra antes del teardown (LS8).
  if (!vi.isFakeTimers()) await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
  vi.stubGlobal('ResizeObserver', RO)
})

const programa = (id: number, nombre: string) =>
  ({
    id,
    userId: 'docente-prueba',
    subjectName: nombre,
    iconName: 'book-open',
    colorName: 'teal',
    pedagogyProfile: { complexity: 'Intermedia', assessmentStyle: 'mixto', methodology: 'Resolvemos juntos.', degree: '' },
    units: [{ id: 'u1', name: 'Unidad uno', topics: [{ id: 't1', name: 'Tema uno' }] }],
    sourceFileName: null,
    createdAt: '2026-11-01T00:00:00Z',
    nivel: 'Secundario',
    grado: '3er Año',
    jurisdiccion: null,
    createdFrom: 'manual',
  }) as unknown as TeacherProgram

function Arnes({ programas }: { programas: TeacherProgram[] }) {
  const [editar, setEditar] = useState(false)
  const [activa, setActiva] = useState<string | null>(null)
  const panel = {
    dismissOnboarding: vi.fn(),
    selectedSubject: undefined,
    handleSubjectChange: (id: string | null) => setActiva(id),
    activeTeacherProgram: programas.find((p) => `teacher-${p.id}` === activa) ?? null,
    handleDeleteActiveProgram: vi.fn(),
    activeSubject: activa,
    showCreateWizard: false,
    setShowCreateWizard: vi.fn(),
    showEditWizard: editar,
    setShowEditWizard: setEditar,
    showOnboardingModal: false,
    setShowOnboardingModal: vi.fn(),
    initialWizardPath: null,
    setInitialWizardPath: vi.fn(),
    showDeleteDialog: false,
    setShowDeleteDialog: vi.fn(),
    showDetailDialog: false,
    setShowDetailDialog: vi.fn(),
    showOnlyMySubjects: false,
    setShowOnlyMySubjects: vi.fn(),
    showFilters: false,
    setShowFilters: vi.fn(),
    teacherPrograms: programas,
    materiasLeidas: true,
    teacherProgramFilters: { name: '', level: '', degree: '', mode: '', createdAfter: '' },
    teacherSection: 'materias',
    addTeacherProgram: vi.fn(),
    updateTeacherProgram: vi.fn(),
    setTeacherProgramFilters: vi.fn(),
    setTeacherSection: vi.fn(),
  }
  return <MisMaterias panel={panel as unknown as PanelDocente} />
}

function simularCurriculum() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.startsWith('/api/curriculum/grades')) return new Response(JSON.stringify({ grades: [] }))
      if (url.startsWith('/api/curriculum/subjects')) return new Response(JSON.stringify({ subjects: [] }))
      return new Response(JSON.stringify({ axes: [] }))
    }),
  )
}

describe('Mis materias — el foco al cerrar el wizard de editar (AF3)', () => {
  it('abierto con el lápiz «Editar X» y cerrado con Escape, el foco vuelve a ese lápiz', async () => {
    simularCurriculum()
    render(<Arnes programas={[programa(1, 'Física de Prueba'), programa(2, 'Química de Prueba')]} />)
    const lapiz = screen.getByRole('button', { name: MIS_MATERIAS.editar('Química de Prueba') })
    await userEvent.click(lapiz)
    expect(await screen.findByRole('dialog', { name: WIZARD_TEMARIO.tituloEditar })).toBeTruthy()

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape', code: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: WIZARD_TEMARIO.tituloEditar })).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(lapiz))
  })

  it('con dos materias vuelve al lápiz de la que se abrió, no al de la otra', async () => {
    simularCurriculum()
    render(<Arnes programas={[programa(1, 'Física de Prueba'), programa(2, 'Química de Prueba')]} />)
    const lapiz = screen.getByRole('button', { name: MIS_MATERIAS.editar('Física de Prueba') })
    const otro = screen.getByRole('button', { name: MIS_MATERIAS.editar('Química de Prueba') })
    await userEvent.click(lapiz)
    const dialogo = await screen.findByRole('dialog', { name: WIZARD_TEMARIO.tituloEditar })
    fireEvent.keyDown(dialogo, { key: 'Escape', code: 'Escape' })
    await waitFor(() => expect(document.activeElement).toBe(lapiz))
    expect(document.activeElement).not.toBe(otro)
  })
})
