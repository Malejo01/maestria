// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MisMaterias } from './mis-materias'
import { CARGA_FALLIDA, MIS_MATERIAS, MIS_MATERIAS_ARMAR } from '@/lib/textos'
import type { PanelDocente } from '@/components/docente/use-panel-docente'
import type { TeacherProgram } from '@/lib/types'

/**
 * Tanda AF · AF3. Las tarjetas de «Mis materias» se alcanzan con el teclado:
 * una tarjeta es un botón de verdad (un clic o Enter abre el detalle), y el
 * lápiz y el tacho son botones aparte con su aria-label. En el selector del
 * modo «crear», la tarjeta elige la materia y expone aria-pressed.
 * Los diálogos que cuelgan de la sección van simulados. Datos ficticios.
 */
vi.mock('@/components/teacher-subject-wizard', () => ({ TeacherSubjectWizard: () => null }))
vi.mock('@/components/teacher-onboarding-modal', () => ({ TeacherOnboardingModal: () => null }))
vi.mock('@/components/docente/subir-programa', () => ({ SubirPrograma: () => null }))
vi.mock('@/components/subject-content', () => ({
  SubjectContent: ({ alRevisar, alCargarPreguntas }: { alRevisar?: (abierta: boolean) => void; alCargarPreguntas?: (cargadas: boolean) => void }) => (
    <>
      <button onClick={() => alRevisar?.(true)}>abrir revisión</button>
      <button onClick={() => alRevisar?.(false)}>cerrar revisión</button>
      <button onClick={() => alCargarPreguntas?.(true)}>preguntas cargadas</button>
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

describe('Mis materias — la tarjeta es un botón (AF3)', () => {
  it('cada tarjeta tiene un botón «Ver el detalle de X» con aria-haspopup, y no es un div con onClick', () => {
    dibujar(armarPanel())
    const boton = screen.getByRole('button', { name: MIS_MATERIAS.verDetalle('Física de Prueba') })
    expect(boton.tagName).toBe('BUTTON')
    expect(boton.getAttribute('aria-haspopup')).toBe('dialog')
    expect(boton.getAttribute('aria-pressed')).toBeNull()
    expect(boton.getAttribute('tabindex')).not.toBe('-1')
    expect(screen.getByRole('button', { name: MIS_MATERIAS.verDetalle('Química de Prueba') })).toBeTruthy()
  })

  it('un clic abre el detalle de esa materia (un solo clic, no doble)', async () => {
    const panel = armarPanel()
    dibujar(panel)
    await userEvent.click(screen.getByRole('button', { name: MIS_MATERIAS.verDetalle('Química de Prueba') }))
    expect(panel.handleSubjectChange).toHaveBeenCalledWith('teacher-2')
    expect(panel.setShowDetailDialog).toHaveBeenCalledTimes(1)
    expect(panel.setShowDetailDialog).toHaveBeenCalledWith(true)
  })

  it('con el teclado: el botón recibe el foco y Enter (y Espacio) abren el detalle', async () => {
    const panel = armarPanel()
    dibujar(panel)
    const boton = screen.getByRole('button', { name: MIS_MATERIAS.verDetalle('Física de Prueba') })
    boton.focus()
    expect(document.activeElement).toBe(boton)
    await userEvent.keyboard('{Enter}')
    expect(panel.setShowDetailDialog).toHaveBeenCalledWith(true)
    await userEvent.keyboard(' ')
    expect(panel.setShowDetailDialog).toHaveBeenCalledTimes(2)
  })

  it('BM2j · dos materias con el mismo nombre: Editar y Eliminar llevan el nombre completo y no se repiten', () => {
    const a = programa(1, 'Matemática', { nivel: 'Secundario', grado: '2.º Sec.' })
    const b = programa(2, 'Matemática', { nivel: 'Superior', grado: '1.º Sup.' })
    dibujar(armarPanel({ teacherPrograms: [a, b] }))
    const nombres = screen.getAllByRole('button').map((x) => x.getAttribute('aria-label') ?? '')
    const editar = nombres.filter((n) => n.startsWith('Editar '))
    const eliminar = nombres.filter((n) => n.startsWith('Eliminar '))
    expect(editar).toHaveLength(2)
    expect(new Set(editar).size).toBe(2)
    expect(new Set(eliminar).size).toBe(2)
  })

  it('AQ4: Tab se detiene una vez por tarjeta (el detalle); el lápiz y el tacho siguen ahí para el mouse y el dedo', async () => {
    dibujar(armarPanel({ teacherPrograms: [programa(1, 'Física de Prueba')] }))
    const lapiz = screen.getByRole('button', { name: MIS_MATERIAS.editar('Física de Prueba') })
    const tacho = screen.getByRole('button', { name: MIS_MATERIAS.eliminar('Física de Prueba') })
    expect(lapiz.getAttribute('tabindex')).toBe('-1')
    expect(tacho.getAttribute('tabindex')).toBe('-1')
    const alcanzados = new Set<string>()
    for (let i = 0; i < 12; i++) {
      await userEvent.tab()
      const nombre = document.activeElement?.getAttribute('aria-label')
      if (nombre) alcanzados.add(nombre)
    }
    expect(alcanzados.has(MIS_MATERIAS.verDetalle('Física de Prueba'))).toBe(true)
    expect(alcanzados.has(MIS_MATERIAS.editar('Física de Prueba'))).toBe(false)
    expect(alcanzados.has(MIS_MATERIAS.eliminar('Física de Prueba'))).toBe(false)
  })

  it('AQ4: lo que el lápiz y el tacho hacían con el mouse, el teclado lo hace desde el detalle', async () => {
    const panel = armarPanel({
      teacherPrograms: [programa(1, 'Física de Prueba')],
      showDetailDialog: true,
      activeTeacherProgram: programa(1, 'Física de Prueba'),
      activeSubject: 'teacher-1',
    })
    dibujar(panel)
    await userEvent.click(screen.getByRole('button', { name: MIS_MATERIAS.eliminarMateria }))
    expect(panel.setShowDetailDialog).toHaveBeenCalledWith(false)
    expect(panel.setShowDeleteDialog).toHaveBeenCalledWith(true)
    await userEvent.click(screen.getByRole('button', { name: MIS_MATERIAS.editarMateria }))
    expect(panel.setShowEditWizard).toHaveBeenCalledWith(true)
  })

  it('el lápiz y el tacho son botones aparte, con aria-label propio y fuera del botón del detalle', () => {
    dibujar(armarPanel())
    const detalle = screen.getByRole('button', { name: MIS_MATERIAS.verDetalle('Física de Prueba') })
    const lapiz = screen.getByRole('button', { name: MIS_MATERIAS.editar('Física de Prueba') })
    const tacho = screen.getByRole('button', { name: MIS_MATERIAS.eliminar('Física de Prueba') })
    expect(lapiz.tagName).toBe('BUTTON')
    expect(tacho.tagName).toBe('BUTTON')
    // Sin botones anidados: el detalle no contiene a los otros dos.
    expect(detalle.contains(lapiz)).toBe(false)
    expect(detalle.contains(tacho)).toBe(false)
  })

  it('el lápiz abre la edición y NO el detalle; el tacho abre el borrado y NO el detalle', async () => {
    const panel = armarPanel()
    dibujar(panel)
    await userEvent.click(screen.getByRole('button', { name: MIS_MATERIAS.editar('Física de Prueba') }))
    expect(panel.handleSubjectChange).toHaveBeenCalledWith('teacher-1')
    expect(panel.setShowEditWizard).toHaveBeenCalledWith(true)
    expect(panel.setShowDetailDialog).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: MIS_MATERIAS.eliminar('Química de Prueba') }))
    expect(panel.handleSubjectChange).toHaveBeenCalledWith('teacher-2')
    expect(panel.setShowDeleteDialog).toHaveBeenCalledWith(true)
    expect(panel.setShowDetailDialog).not.toHaveBeenCalled()
  })

  it('sin materias: dice que no hay y no dibuja ninguna tarjeta', () => {
    dibujar(armarPanel({ teacherPrograms: [] }))
    expect(screen.getByText(MIS_MATERIAS.vacio.titulo)).toBeTruthy()
    expect(screen.getAllByRole('button', { name: MIS_MATERIAS.vacio.crear }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /^Ver el detalle de/ })).toBeNull()
  })

  it('en «Crear», mientras se leen las materias no dice que no hay ninguna', () => {
    dibujar(armarPanel({ teacherSection: 'crear', teacherPrograms: [], materiasLeidas: false }))
    expect(screen.queryByText(MIS_MATERIAS.vacio.titulo)).toBeNull()
    cleanup()
    dibujar(armarPanel({ teacherSection: 'crear', teacherPrograms: [], materiasLeidas: true }))
    expect(screen.getByText(MIS_MATERIAS.vacio.titulo)).toBeTruthy()
  })

  it('con muchas materias hay un botón de detalle por cada una', () => {
    const muchas = Array.from({ length: 12 }, (_, i) => programa(i + 1, `Materia de prueba ${i + 1}`))
    dibujar(armarPanel({ teacherPrograms: muchas }))
    expect(screen.getAllByRole('button', { name: /^Ver el detalle de/ })).toHaveLength(12)
  })
})

describe('Mis materias — «Sin programa» (AE3, que AF3 no rompe)', () => {
  const pendiente = programa(3, 'Otra Materia de Prueba', { units: [] })

  it('una materia sin unidades muestra «Sin programa», su explicación y «Subir programa»; no ofrece «Crear tarea»', () => {
    dibujar(armarPanel({ teacherPrograms: [pendiente] }))
    expect(screen.getByText(MIS_MATERIAS.sinPrograma)).toBeTruthy()
    expect(screen.getByText(MIS_MATERIAS.sinProgramaExplicacion)).toBeTruthy()
    expect(screen.getByRole('button', { name: MIS_MATERIAS.subirPrograma })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Crear tarea' })).toBeNull()
  })

  it('el botón del detalle apunta a la explicación con aria-describedby', () => {
    dibujar(armarPanel({ teacherPrograms: [pendiente] }))
    const boton = screen.getByRole('button', { name: MIS_MATERIAS.verDetalle('Otra Materia de Prueba') })
    const id = boton.getAttribute('aria-describedby')
    expect(id).toBeTruthy()
    expect(document.getElementById(id!)?.textContent).toBe(MIS_MATERIAS.sinProgramaExplicacion)
  })

  it('«Subir programa» no abre el detalle', async () => {
    const panel = armarPanel({ teacherPrograms: [pendiente] })
    dibujar(panel)
    await userEvent.click(screen.getByRole('button', { name: MIS_MATERIAS.subirPrograma }))
    expect(panel.setShowDetailDialog).not.toHaveBeenCalled()
  })

  it('una materia con programa NO dice «Sin programa» y sí ofrece «Crear tarea»', () => {
    dibujar(armarPanel({ teacherPrograms: [programa(1, 'Física de Prueba')] }))
    expect(screen.queryByText(MIS_MATERIAS.sinPrograma)).toBeNull()
    expect(screen.getByRole('button', { name: 'Crear tarea' })).toBeTruthy()
  })
})

describe('Mis materias — el modo «crear» elige la materia (AF3)', () => {
  it('«Elegir X» con aria-pressed, sin aria-haspopup; el clic elige y no abre el detalle', async () => {
    const panel = armarPanel({ teacherSection: 'crear', activeSubject: 'teacher-2' })
    dibujar(panel)
    const fisica = screen.getByRole('button', { name: MIS_MATERIAS.elegir('Física de Prueba') })
    const quimica = screen.getByRole('button', { name: MIS_MATERIAS.elegir('Química de Prueba') })
    expect(fisica.getAttribute('aria-pressed')).toBe('false')
    expect(quimica.getAttribute('aria-pressed')).toBe('true')
    expect(fisica.getAttribute('aria-haspopup')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Ver el detalle de/ })).toBeNull()

    await userEvent.click(fisica)
    expect(panel.handleSubjectChange).toHaveBeenCalledWith('teacher-1')
    expect(panel.setShowDetailDialog).not.toHaveBeenCalled()
  })

  it('con el teclado, Enter sobre «Elegir X» elige la materia', async () => {
    const panel = armarPanel({ teacherSection: 'crear' })
    dibujar(panel)
    screen.getByRole('button', { name: MIS_MATERIAS.elegir('Química de Prueba') }).focus()
    await userEvent.keyboard('{Enter}')
    expect(panel.handleSubjectChange).toHaveBeenCalledWith('teacher-2')
  })

  it('también acá el lápiz y el tacho son botones aparte', () => {
    dibujar(armarPanel({ teacherSection: 'crear' }))
    expect(screen.getByRole('button', { name: MIS_MATERIAS.editar('Física de Prueba') })).toBeTruthy()
    expect(screen.getByRole('button', { name: MIS_MATERIAS.eliminar('Física de Prueba') })).toBeTruthy()
  })
})

// ─── El foco de los diálogos (AF3) ────────────────────────────────────────────

/** Un panel con estado de verdad para los diálogos que se abren y se cierran. */
function MisMateriasConEstado({ programas }: { programas: TeacherProgram[] }) {
  const [detalle, setDetalle] = useState(false)
  const [borrar, setBorrar] = useState(false)
  const [activa, setActiva] = useState<string | null>(null)
  const panel = armarPanel({
    teacherPrograms: programas,
    activeSubject: activa,
    handleSubjectChange: (id: string | null) => setActiva(id),
    activeTeacherProgram: programas.find((p) => `teacher-${p.id}` === activa) ?? null,
    showDetailDialog: detalle,
    setShowDetailDialog: setDetalle,
    showDeleteDialog: borrar,
    setShowDeleteDialog: setBorrar,
  })
  return <MisMaterias panel={panel as unknown as PanelDocente} />
}

describe('Mis materias — el foco de los diálogos (AF3)', () => {
  const programas = [programa(1, 'Física de Prueba'), programa(2, 'Química de Prueba')]

  it('al abrir el detalle el foco va al título de la materia', async () => {
    render(<MisMateriasConEstado programas={programas} />)
    await userEvent.click(screen.getByRole('button', { name: MIS_MATERIAS.verDetalle('Química de Prueba') }))
    const titulo = await screen.findByRole('heading', { name: 'Química de Prueba' })
    await waitFor(() => expect(document.activeElement).toBe(titulo))
  })

  it('al cerrarlo con Escape el foco vuelve al botón de la tarjeta que lo abrió', async () => {
    render(<MisMateriasConEstado programas={programas} />)
    const boton = screen.getByRole('button', { name: MIS_MATERIAS.verDetalle('Química de Prueba') })
    await userEvent.click(boton)
    await screen.findByRole('heading', { name: 'Química de Prueba' })

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape', code: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Química de Prueba' })).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })

  it('al cerrarlo con la X también vuelve a la tarjeta', async () => {
    render(<MisMateriasConEstado programas={programas} />)
    const boton = screen.getByRole('button', { name: MIS_MATERIAS.verDetalle('Física de Prueba') })
    await userEvent.click(boton)
    await screen.findByRole('heading', { name: 'Física de Prueba' })
    await userEvent.click(screen.getByRole('button', { name: /^(Close|Cerrar)$/ }))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Física de Prueba' })).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })

  it('con dos materias, el foco vuelve a la tarjeta de la que se abrió, no a la otra', async () => {
    render(<MisMateriasConEstado programas={programas} />)
    const primera = screen.getByRole('button', { name: MIS_MATERIAS.verDetalle('Física de Prueba') })
    const segunda = screen.getByRole('button', { name: MIS_MATERIAS.verDetalle('Química de Prueba') })
    await userEvent.click(segunda)
    await screen.findByRole('heading', { name: 'Química de Prueba' })
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape', code: 'Escape' })
    await waitFor(() => expect(document.activeElement).toBe(segunda))
    expect(document.activeElement).not.toBe(primera)
  })

  it('el diálogo de eliminar, al cancelar, devuelve el foco al botón «Eliminar X»', async () => {
    render(<MisMateriasConEstado programas={programas} />)
    const tacho = screen.getByRole('button', { name: MIS_MATERIAS.eliminar('Física de Prueba') })
    await userEvent.click(tacho)
    await userEvent.click(await screen.findByRole('button', { name: MIS_MATERIAS.borrarDialogo.cancelar }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(tacho))
  })
})

describe('Mis materias — toques de 44 px (AU6c)', () => {
  it('«Crear materia», «Filtros» y «Ayuda para crear» miden 44 px de alto', () => {
    dibujar(armarPanel())
    for (const nombre of [MIS_MATERIAS.crearMateria, MIS_MATERIAS.filtros, /Ayuda para crear/]) {
      expect(screen.getByRole('button', { name: nombre }).className).toContain('h-11')
    }
  })
})

describe('CE6 · si falla la carga de materias, es un error y no un vacío', () => {
  it('con error muestra «Reintentar» y no «Todavía no cargaste ninguna materia»', async () => {
    const reintentar = vi.fn()
    dibujar(armarPanel({ teacherPrograms: [], materiasLeidas: true, materiasConError: true, reintentarMaterias: reintentar }))
    expect(screen.queryByText(MIS_MATERIAS.vacio.titulo)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(reintentar).toHaveBeenCalledTimes(1)
  })
  it('EQB9.4 · Materias y Armar muestran un solo mensaje de error, y Armar no pide «Elegí una materia»', () => {
    for (const teacherSection of ['materias', 'crear']) {
      dibujar(armarPanel({ teacherSection, teacherPrograms: [], materiasLeidas: true, materiasConError: true }))
      expect(screen.getAllByText('No pudimos cargar tus materias.')).toHaveLength(1)
      expect(screen.getByText(CARGA_FALLIDA.sinDetalle)).toBeTruthy()
      expect(screen.getAllByRole('button', { name: 'Reintentar' })).toHaveLength(1)
      expect(document.body.textContent).not.toMatch(/No pudimos leer tus materias|falló la consulta/)
      expect(screen.queryByText(MIS_MATERIAS_ARMAR.elegiUnaMateria)).toBeNull()
      cleanup()
    }
  })
  it('sin error y sin materias sigue el vacío de siempre', () => {
    dibujar(armarPanel({ teacherPrograms: [], materiasLeidas: true, materiasConError: false }))
    expect(screen.getByText(MIS_MATERIAS.vacio.titulo)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
  })
})

describe('EQB6.3 · estructura y nombres (H05, H10)', () => {
  it('H10 · «Filtros» lleva aria-expanded y aria-controls apunta al panel solo cuando existe', () => {
    dibujar(armarPanel())
    const cerrado = screen.getByRole('button', { name: MIS_MATERIAS.filtros })
    expect(cerrado.getAttribute('aria-expanded')).toBe('false')
    expect(cerrado.hasAttribute('aria-controls')).toBe(false)
    cleanup()
    dibujar(armarPanel({ showFilters: true }))
    const abierto = screen.getByRole('button', { name: MIS_MATERIAS.filtros })
    expect(abierto.getAttribute('aria-expanded')).toBe('true')
    expect(document.getElementById(abierto.getAttribute('aria-controls') as string)).not.toBeNull()
  })

  it('H05 · Armar tiene un único h1: «Armar la tarea» con la materia elegida, y el selector sin ella', () => {
    dibujar(armarPanel({ teacherSection: 'crear', selectedSubject: 'Física de Prueba' }))
    const h1 = screen.getAllByRole('heading', { level: 1 })
    expect(h1).toHaveLength(1)
    expect(h1[0].textContent).toBe('Armar la tarea')
    cleanup()
    dibujar(armarPanel({ teacherSection: 'crear' }))
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })
})

describe('EQB15.2 · el encabezado de Armar y la revisión', () => {
  it('con la revisión abierta no se dibuja «Elegí los temas» ni «Cambiar materia»; al cerrarla vuelve', () => {
    const elegida = programa(1, 'Física de Prueba')
    dibujar(armarPanel({ teacherSection: 'crear', selectedSubject: { id: 'teacher-1', name: 'Física de Prueba', units: elegida.units }, activeTeacherProgram: elegida }))
    expect(screen.getByRole('button', { name: MIS_MATERIAS_ARMAR.cambiarMateria })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'abrir revisión' }))
    expect(screen.queryByRole('button', { name: MIS_MATERIAS_ARMAR.cambiarMateria })).toBeNull()
    expect(screen.queryByText(MIS_MATERIAS_ARMAR.elegiLosTemas)).toBeNull()
    expect(screen.getByRole('heading', { level: 1 }).className).toContain('sr-only')
    fireEvent.click(screen.getByRole('button', { name: 'cerrar revisión' }))
    expect(screen.getByRole('button', { name: MIS_MATERIAS_ARMAR.cambiarMateria })).toBeTruthy()
  })
})

describe('ux73 · Armar con las preguntas ya cargadas', () => {
  it('la bajada no pide elegir temas', () => {
    const elegida = programa(1, 'Física de Prueba')
    dibujar(armarPanel({ teacherSection: 'crear', selectedSubject: { id: 'teacher-1', name: 'Física de Prueba', units: elegida.units }, activeTeacherProgram: elegida }))
    expect(screen.getByText(MIS_MATERIAS_ARMAR.elegiLosTemas)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'preguntas cargadas' }))
    expect(screen.queryByText(MIS_MATERIAS_ARMAR.elegiLosTemas)).toBeNull()
    expect(screen.getByText('Revisá que sea lo que querés mandar.')).toBeTruthy()
  })
})
