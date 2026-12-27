// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { MisMaterias } from './mis-materias'
import type { PanelDocente } from '@/components/docente/use-panel-docente'
import type { TeacherProgram } from '@/lib/types'

/** EQD8.2 · `?destacar=` del buscador: la materia recibe el foco, sin filtros que la escondan. Datos ficticios. */
const url = vi.hoisted(() => ({ query: '' }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.query), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock('@/components/teacher-subject-wizard', () => ({ TeacherSubjectWizard: () => null }))
vi.mock('@/components/teacher-onboarding-modal', () => ({ TeacherOnboardingModal: () => null }))
vi.mock('@/components/docente/subir-programa', () => ({ SubirPrograma: () => null }))
vi.mock('@/components/subject-content', () => ({
  SubjectContent: ({ alRevisar }: { alRevisar?: (abierta: boolean) => void }) => (
    <>
      <button onClick={() => alRevisar?.(true)}>abrir revisión</button>
      <button onClick={() => alRevisar?.(false)}>cerrar revisión</button>
    </>
  ),
}))
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: () => null }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))

// LS136 · «Mis materias» lee `/api/teacher/ejemplo` al montar: sin un servidor, contestaba con un error después de la última
// aserción y movía el estado fuera de act (11 avisos). Por defecto la lectura queda colgada.
beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
})
afterEach(async () => {
  vi.unstubAllGlobals()
  cleanup()
  // Radix programa un timer al cerrar un diálogo: se le da un turno para que corra antes del teardown (LS8).
  if (!vi.isFakeTimers()) await new Promise<void>((resolver) => setTimeout(resolver, 0))
})

const programa = (id: number, nombre: string, extra: Partial<TeacherProgram> = {}): TeacherProgram =>
  ({
    id,
    userId: 'docente-prueba',
    subjectName: nombre,
    iconName: 'book-open',
    colorName: 'teal',
    pedagogyProfile: { complexity: 'Intermedia', assessmentStyle: 'mixto', methodology: 'x', degree: '' },
    units: [{ id: 'u1', name: 'Unidad uno', topics: [{ id: 't1', name: 'Tema uno' }] }],
    sourceFileName: null,
    createdAt: '2026-11-01T00:00:00Z',
    nivel: 'Secundario',
    grado: '3er Año',
    jurisdiccion: null,
    createdFrom: 'manual',
    ...extra,
  }) as TeacherProgram

function armarPanel(extra: Record<string, unknown> = {}) {
  const panel = {
    dismissOnboarding: vi.fn(),
    selectedSubject: undefined,
    handleSubjectChange: vi.fn(),
    activeTeacherProgram: null,
    handleDeleteActiveProgram: vi.fn(),
    activeSubject: null,
    showCreateWizard: false,
    setShowCreateWizard: vi.fn(),
    showEditWizard: false,
    setShowEditWizard: vi.fn(),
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
    teacherPrograms: [programa(1, 'Física de Prueba'), programa(2, 'Química de Prueba')],
    materiasLeidas: true,
    teacherProgramFilters: { name: '', level: '', degree: '', mode: '', createdAfter: '' },
    teacherSection: 'materias',
    addTeacherProgram: vi.fn(),
    updateTeacherProgram: vi.fn(),
    setTeacherProgramFilters: vi.fn(),
    setTeacherSection: vi.fn(),
    ...extra,
  }
  return panel
}

const dibujar = (panel: ReturnType<typeof armarPanel>) => render(<MisMaterias panel={panel as unknown as PanelDocente} />)

describe('MisMaterias · la materia que se buscó', () => {
  it('lleva el foco a la tarjeta, la marca y saca los filtros', async () => {
    url.query = 'seccion=materias&destacar=2'
    window.history.replaceState(null, '', `/teacher?${url.query}`)
    Element.prototype.scrollIntoView = vi.fn()
    const panel = armarPanel()
    dibujar(panel)
    const tarjeta = document.querySelector<HTMLElement>('[data-materia-id="2"]')!
    await waitFor(() => expect(document.activeElement).toBe(tarjeta))
    expect(tarjeta.hasAttribute('data-destacada')).toBe(true)
    expect(tarjeta.className).toContain('data-[destacada]:outline-[3px]')
    expect(panel.setTeacherProgramFilters).toHaveBeenCalledWith({ name: '', level: '', degree: '', mode: '', createdAfter: '' })
    expect(panel.setShowOnlyMySubjects).toHaveBeenCalledWith(false)
    await waitFor(() => expect(window.location.search).toBe('?seccion=materias'))
    url.query = ''
  })

  it('si la materia no existe, el parámetro sale de la dirección', async () => {
    url.query = 'seccion=materias&destacar=99'
    window.history.replaceState(null, '', `/teacher?${url.query}`)
    dibujar(armarPanel({ materiasAlDia: true }))
    await waitFor(() => expect(window.location.search).toBe('?seccion=materias'))
    url.query = ''
  })

  it('el pedido de una tarea no lo toca ni saca filtros', () => {
    url.query = 'seccion=tareas&destacar=2'
    const panel = armarPanel({ materiasAlDia: true })
    dibujar(panel)
    expect(panel.setTeacherProgramFilters).not.toHaveBeenCalled()
    url.query = ''
  })
})
