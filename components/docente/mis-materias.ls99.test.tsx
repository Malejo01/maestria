// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { MisMaterias } from './mis-materias'
import { MIS_MATERIAS } from '@/lib/textos'
import type { PanelDocente } from '@/components/docente/use-panel-docente'
import type { TeacherProgram } from '@/lib/types'

vi.mock('@/components/teacher-subject-wizard', () => ({ TeacherSubjectWizard: () => null }))
vi.mock('@/components/teacher-onboarding-modal', () => ({ TeacherOnboardingModal: () => null }))
// El diálogo real trae el asistente de materia: acá sólo importa que se pide al abrirlo y recibe la materia.
vi.mock('@/components/docente/subir-programa', () => ({
  SubirPrograma: ({ programaId, abierto }: { programaId: number | null; abierto: boolean }) => (abierto ? <p>subir programa abierto {programaId}</p> : null),
}))
vi.mock('@/components/subject-content', () => ({ SubjectContent: () => null }))
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: () => null }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))

afterEach(async () => {
  cleanup()
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
})

const pendiente = {
  id: 3,
  userId: 'docente-prueba',
  subjectName: 'Otra Materia de Prueba',
  iconName: 'book-open',
  colorName: 'teal',
  pedagogyProfile: { complexity: 'Intermedia', assessmentStyle: 'mixto', methodology: 'x', degree: '' },
  units: [],
  sourceFileName: null,
  createdAt: '2026-11-01T00:00:00Z',
  nivel: 'Secundario',
  grado: '3er Año',
  jurisdiccion: null,
  createdFrom: 'manual',
} as unknown as TeacherProgram

const panel = {
  dismissOnboarding: vi.fn(), selectedSubject: undefined, handleSubjectChange: vi.fn(), activeTeacherProgram: null, handleDeleteActiveProgram: vi.fn(),
  activeSubject: null, showCreateWizard: false, setShowCreateWizard: vi.fn(), showEditWizard: false, setShowEditWizard: vi.fn(),
  showOnboardingModal: false, setShowOnboardingModal: vi.fn(), initialWizardPath: null, setInitialWizardPath: vi.fn(),
  showDeleteDialog: false, setShowDeleteDialog: vi.fn(), showDetailDialog: false, setShowDetailDialog: vi.fn(),
  showOnlyMySubjects: false, setShowOnlyMySubjects: vi.fn(), showFilters: false, setShowFilters: vi.fn(),
  teacherPrograms: [pendiente], materiasLeidas: true,
  teacherProgramFilters: { name: '', level: '', degree: '', mode: '', createdAfter: '' },
  teacherSection: 'materias', addTeacherProgram: vi.fn(), updateTeacherProgram: vi.fn(), setTeacherProgramFilters: vi.fn(), setTeacherSection: vi.fn(),
}

describe('MisMaterias · LS104 · «Subir programa» se baja al abrirlo', () => {
  it('«Subir programa» en la tarjeta abre el diálogo de esa materia', async () => {
    render(<MisMaterias panel={panel as unknown as PanelDocente} />)
    expect(screen.queryByText(/subir programa abierto/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: MIS_MATERIAS.subirPrograma }))
    await waitFor(() => expect(screen.getByText('subir programa abierto 3')).toBeTruthy())
  })

  it('no importa el diálogo de forma estática (no viaja con la pantalla)', () => {
    const fuente = readFileSync(path.join(__dirname, 'mis-materias.tsx'), 'utf8')
    expect(fuente).not.toMatch(/^import \{ SubirPrograma \} from/m)
  })
})
