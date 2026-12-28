// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ProgresoPorUnidad } from '@/components/autodidacta/progreso-por-unidad'
import { ArmarDiagnostico } from '@/components/docente/armar-diagnostico'
import { MisMaterias } from '@/components/docente/mis-materias'
import { AUTODIDACTA_PROGRESO, DIAGNOSTICO, MIS_MATERIAS } from '@/lib/textos'
import type { PanelDocente } from '@/components/docente/use-panel-docente'
import type { TeacherProgram } from '@/lib/types'

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(''), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/components/teacher-subject-wizard', () => ({ TeacherSubjectWizard: () => null }))
vi.mock('@/components/teacher-onboarding-modal', () => ({ TeacherOnboardingModal: () => null }))
vi.mock('@/components/docente/subir-programa', () => ({ SubirPrograma: () => null }))
vi.mock('@/components/subject-content', () => ({ SubjectContent: () => null }))
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: () => null }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))

/** LS353 · Una lista que llega vacía no deja un encabezado solo: dice qué pasa. */
afterEach(() => cleanup())

describe('estados vacíos', () => {
  it('«Cómo vas en cada unidad» sin unidades dice que todavía no hay', () => {
    render(<ProgresoPorUnidad unidades={[]} estados={[]} />)
    expect(screen.getByText(AUTODIDACTA_PROGRESO.sinUnidades)).toBeTruthy()
  })

  it('armar un diagnóstico con una materia sin temas lo dice en lugar de dejar la lista vacía', () => {
    render(<ArmarDiagnostico abierto onCambiar={() => {}} destino={{ alumno: 'u9' }} nombre="Bruno" materia="Matemática" unidades={[{ id: 'u1', name: 'Unidad I', topics: [] }]} temasDificiles={[]} alTerminar={() => {}} />)
    expect(screen.getByText(DIAGNOSTICO.dialogo.sinTemas)).toBeTruthy()
  })

  it('el detalle de una materia sin unidades dice que el temario está vacío', () => {
    const vacia = {
      id: 3, userId: 'docente-prueba', subjectName: 'Materia de Prueba', iconName: 'book-open', colorName: 'teal',
      pedagogyProfile: { complexity: 'Intermedia', assessmentStyle: 'mixto', methodology: '', degree: '' },
      units: [], sourceFileName: null, createdAt: '2026-11-01T00:00:00Z', nivel: 'Secundario', grado: '3er Año', jurisdiccion: null, createdFrom: 'manual',
    } as unknown as TeacherProgram
    const panel = {
      dismissOnboarding: vi.fn(), selectedSubject: undefined, handleSubjectChange: vi.fn(), activeTeacherProgram: vacia, handleDeleteActiveProgram: vi.fn(),
      activeSubject: null, showCreateWizard: false, setShowCreateWizard: vi.fn(), showEditWizard: false, setShowEditWizard: vi.fn(),
      showOnboardingModal: false, setShowOnboardingModal: vi.fn(), initialWizardPath: null, setInitialWizardPath: vi.fn(),
      showDeleteDialog: false, setShowDeleteDialog: vi.fn(), showDetailDialog: true, setShowDetailDialog: vi.fn(),
      showOnlyMySubjects: false, setShowOnlyMySubjects: vi.fn(), showFilters: false, setShowFilters: vi.fn(),
      teacherPrograms: [vacia], materiasLeidas: true,
      teacherProgramFilters: { name: '', level: '', degree: '', mode: '', createdAfter: '' },
      teacherSection: 'materias', addTeacherProgram: vi.fn(), updateTeacherProgram: vi.fn(), setTeacherProgramFilters: vi.fn(), setTeacherSection: vi.fn(),
    }
    render(<MisMaterias panel={panel as unknown as PanelDocente} />)
    expect(screen.getByText(MIS_MATERIAS.temarioVacio)).toBeTruthy()
  })
})
