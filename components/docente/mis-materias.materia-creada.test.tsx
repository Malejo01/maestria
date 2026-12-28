// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MisMaterias } from './mis-materias'
import { TAREA_SIN_TERMINAR, MATERIA_CREADA_EN_ARMAR as T, ARMAR_TAREA, MIS_MATERIAS, SEGUIR_CON_EL_CURSO, SEGUIR_CON_IMPORTAR } from '@/lib/textos'
import type { PanelDocente } from '@/components/docente/use-panel-docente'
import type { TeacherProgram } from '@/lib/types'

/**
 * EQB23.3 (H4) · Al crear la primera materia desde Armar, la pantalla vuelve arriba, el foco va al título y un aviso
 * dice qué sigue. El asistente se simula: acá se prueba lo que hace Armar cuando termina. Datos ficticios.
 */
const programa = {
  id: 7,
  userId: 'docente-prueba',
  subjectName: 'Física de Prueba',
  iconName: 'book-open',
  colorName: 'teal',
  pedagogyProfile: { complexity: 'Intermedia', assessmentStyle: 'mixto', methodology: '', degree: '' },
  units: [{ id: 'u1', name: 'Unidad uno', topics: [{ id: 't1', name: 'Tema uno' }] }],
  sourceFileName: null,
  createdAt: '2026-11-01T00:00:00Z',
  nivel: 'Secundario',
  grado: '3er Año',
  jurisdiccion: null,
  createdFrom: 'manual',
} as unknown as TeacherProgram

const sinAvisoAlCrear = vi.hoisted(() => vi.fn())
vi.mock('@/components/teacher-subject-wizard', () => ({
  TeacherSubjectWizard: ({ open, onProgramCreated, onOpenChange, onCloseAutoFocus, sinAvisoAlCrear: sinAviso }: {
    sinAvisoAlCrear?: boolean
    open: boolean
    onProgramCreated: (p: TeacherProgram) => void
    onOpenChange: (o: boolean) => void
    onCloseAutoFocus?: (e: Event) => void
  }) =>
    open ? (
      <button
        type="button"
        onClick={() => {
          sinAvisoAlCrear(Boolean(sinAviso))
          onProgramCreated(programa)
          onOpenChange(false)
          setTimeout(() => onCloseAutoFocus?.(new Event('cierre', { cancelable: true })), 0)
        }}
      >
        terminar
      </button>
    ) : null,
}))
vi.mock('@/components/teacher-onboarding-modal', () => ({ TeacherOnboardingModal: () => null }))
vi.mock('@/components/docente/subir-programa', () => ({ SubirPrograma: () => null }))
vi.mock('@/components/subject-content', () => ({ SubjectContent: () => null }))
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: () => null }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))

afterEach(() => {
  sinAvisoAlCrear.mockClear()
  cleanup()
  vi.unstubAllGlobals()
})

function Arnes({ inicial = 'crear', tareas = [], alCambiarSeccion, despues = null }: { inicial?: string; tareas?: unknown[]; alCambiarSeccion?: (s: string) => void; despues?: 'curso' | 'importar' | null }) {
  const [programas, setProgramas] = useState<TeacherProgram[]>([])
  const [abierto, setAbierto] = useState(false)
  const [seccion, setSeccion] = useState(inicial)
  const materia = programas[0] ? { id: 'teacher-7', programId: 7, name: programas[0].subjectName, units: programas[0].units } : undefined
  const panel = {
    dismissOnboarding: vi.fn(),
    selectedSubject: materia,
    handleSubjectChange: vi.fn(),
    activeTeacherProgram: null,
    handleDeleteActiveProgram: vi.fn(),
    activeSubject: materia?.id ?? null,
    showCreateWizard: abierto,
    setShowCreateWizard: setAbierto,
    showEditWizard: false,
    setShowEditWizard: vi.fn(),
    showOnboardingModal: false,
    despuesDeCrear: despues,
    setDespuesDeCrear: vi.fn(),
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
    materiasConError: false,
    teacherProgramFilters: { name: '', level: '', degree: '', mode: '', createdAfter: '' },
    teacherSection: seccion,
    teacherQuizzes: tareas,
    seccionDeLaBarra: 'tareas',
    addTeacherProgram: (p: TeacherProgram) => setProgramas([p]),
    updateTeacherProgram: vi.fn(),
    setTeacherProgramFilters: vi.fn(),
    setTeacherSection: (s: string) => {
      alCambiarSeccion?.(s)
      setSeccion(s)
    },
  }
  return (
    <>
      <button type="button" onClick={() => setSeccion(seccion === 'crear' ? 'cuestionarios' : 'crear')}>otra pestaña</button>
      <MisMaterias panel={panel as unknown as PanelDocente} />
    </>
  )
}

async function crearDesdeArmar() {
  const scrollTo = vi.fn()
  vi.stubGlobal('scrollTo', scrollTo)
  render(<Arnes />)
  expect(screen.queryByText(T.texto)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: MIS_MATERIAS.vacio.crear }))
  fireEvent.click(screen.getByRole('button', { name: 'terminar' }))
  const titulo = await screen.findByRole('heading', { level: 1, name: ARMAR_TAREA.pasoTemas })
  await waitFor(() => expect(document.activeElement).toBe(titulo))
  return { scrollTo, titulo }
}

describe('EQB23.3 · Armar después de crear la materia', () => {
  it('sube al principio, enfoca el H1 y muestra el aviso', async () => {
    const { scrollTo } = await crearDesdeArmar()
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }))
    expect(screen.getByRole('status', { name: T.etiqueta }).textContent).toContain(T.texto)
  })

  it('EQB26.2 · desde Armar el asistente no dispara su aviso flotante', async () => {
    await crearDesdeArmar()
    expect(sinAvisoAlCrear).toHaveBeenCalledWith(true)
  })

  it('EQB26.2 · desde Materias el aviso flotante sigue', () => {
    render(<Arnes inicial="materias" />)
    fireEvent.click(screen.getAllByRole('button', { name: MIS_MATERIAS.vacio.crear })[0])
    fireEvent.click(screen.getByRole('button', { name: 'terminar' }))
    expect(sinAvisoAlCrear).toHaveBeenCalledWith(false)
  })

  it('EQB26.2b · una región de estado siempre montada anuncia «Materia creada» y se vacía al cerrar', async () => {
    const anuncio = () => document.querySelector('[data-anuncio-materia-creada]') as HTMLElement
    await crearDesdeArmar()
    expect(anuncio().getAttribute('role')).toBe('status')
    await waitFor(() => expect(anuncio().textContent).toBe(T.texto))
    fireEvent.click(screen.getByRole('button', { name: T.entendido }))
    await waitFor(() => expect(anuncio().textContent).toBe(''))
  })

  it('el aviso se va con «Entendido» y el foco vuelve al título', async () => {
    const { titulo } = await crearDesdeArmar()
    fireEvent.click(screen.getByRole('button', { name: T.entendido }))
    await waitFor(() => expect(screen.queryByText(T.texto)).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(titulo))
  })

  it('el aviso se va al cambiar de pestaña y no vuelve', async () => {
    await crearDesdeArmar()
    fireEvent.click(screen.getByRole('button', { name: 'otra pestaña' }))
    await waitFor(() => expect(screen.queryByText(T.texto)).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'otra pestaña' }))
    expect(screen.queryByText(T.texto)).toBeNull()
  })
})

describe('EQB29.3 (H11) · Armar con una tarea sin terminar', () => {
  const tareas = [{ id: 3, borrador: false }, { id: 9, borrador: true }]

  it('avisa y «Seguir revisando» lleva a revisarla', () => {
    const alCambiar = vi.fn()
    render(<Arnes tareas={tareas} alCambiarSeccion={alCambiar} />)
    expect(screen.getByRole('status', { name: TAREA_SIN_TERMINAR.etiqueta }).textContent).toContain(TAREA_SIN_TERMINAR.texto)
    const enlace = screen.getByRole('link', { name: TAREA_SIN_TERMINAR.seguir })
    expect(enlace.getAttribute('href')).toBe('/teacher?seccion=tareas&revisar=9')
    enlace.addEventListener('click', (e) => e.preventDefault())
    fireEvent.click(enlace)
    expect(alCambiar).toHaveBeenCalledWith('cuestionarios')
  })

  it('sin borradores, o fuera de Armar, no avisa', () => {
    render(<Arnes tareas={[tareas[0]]} />)
    expect(screen.queryByText(TAREA_SIN_TERMINAR.texto)).toBeNull()
    cleanup()
    render(<Arnes inicial="materias" tareas={tareas} />)
    expect(screen.queryByText(TAREA_SIN_TERMINAR.texto)).toBeNull()
  })
})

describe('EQB31.1 · el aviso de tarea sin terminar se anuncia', () => {
  it('la región está montada antes de que lleguen las tareas y recibe el texto', () => {
    const { container, rerender } = render(<Arnes tareas={[]} />)
    const region = container.querySelector('[data-anuncio-tarea-sin-terminar]')!
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
    rerender(<Arnes tareas={[{ id: 9, borrador: true }]} />)
    expect(container.querySelector('[data-anuncio-tarea-sin-terminar]')).toBe(region)
    expect(region.textContent).toBe(TAREA_SIN_TERMINAR.texto)
  })
})

describe('EQD7.2 · «Crear curso» sin materia', () => {
  it('creada la materia, ofrece seguir con el curso de esa materia', () => {
    render(<Arnes inicial="materias" despues="curso" />)
    fireEvent.click(screen.getAllByRole('button', { name: MIS_MATERIAS.vacio.crear })[0])
    fireEvent.click(screen.getByRole('button', { name: 'terminar' }))
    expect(screen.getByRole('link', { name: SEGUIR_CON_EL_CURSO.seguir }).getAttribute('href')).toBe('/teacher?seccion=alumnos&vista=grupos&crear=grupo&materia=7')
    fireEvent.click(screen.getByRole('button', { name: SEGUIR_CON_EL_CURSO.despues }))
    expect(screen.queryByText(SEGUIR_CON_EL_CURSO.texto)).toBeNull()
  })

  it('si no venía de ahí, no lo ofrece', () => {
    render(<Arnes inicial="materias" />)
    fireEvent.click(screen.getAllByRole('button', { name: MIS_MATERIAS.vacio.crear })[0])
    fireEvent.click(screen.getByRole('button', { name: 'terminar' }))
    expect(screen.queryByText(SEGUIR_CON_EL_CURSO.texto)).toBeNull()
  })
})

describe('EQD7.2 (revisión) · venía de importar sin materia', () => {
  it('creada la materia, ofrece volver a traer las preguntas', () => {
    render(<Arnes inicial="materias" despues="importar" />)
    fireEvent.click(screen.getAllByRole('button', { name: MIS_MATERIAS.vacio.crear })[0])
    fireEvent.click(screen.getByRole('button', { name: 'terminar' }))
    expect(screen.getByRole('link', { name: SEGUIR_CON_IMPORTAR.seguir }).getAttribute('href')).toBe('/teacher/importar')
  })
})
