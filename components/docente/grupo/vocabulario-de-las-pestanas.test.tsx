// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PlanillaDelGrupo } from './planilla-del-grupo'
import { TemasDelGrupo } from './temas-del-grupo'
import { DiagnosticosDelGrupo } from './diagnosticos-del-grupo'
import { AvisoDeInvitados } from './aviso-de-invitados'
import { ReportesDelGrupo } from './reportes-del-grupo'
import { PreguntasDeLaTarea } from './preguntas-de-la-tarea'
import type { AlumnoDelInforme } from './use-informe-del-grupo'
import { vocabularioDe } from '@/lib/textos'

/**
 * EQB19.1 · Las pestañas Alumnos, Temas y Diagnósticos (y lo que se ve con ellas): la docente de curso lee «curso»,
 * la particular «la materia» o «tus alumnos», y sin modalidad todo queda como antes.
 */
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/teacher/grupos/4',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/components/classroom-student-dialog', () => ({ ClassroomStudentDialog: () => null }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const MODOS = {
  sin: {},
  curso: { vocabulario: vocabularioDe('curso') },
  particular: { particular: true },
}

const texto = () => document.body.textContent ?? ''

const responder = (cuerpo: unknown) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(cuerpo), { status: 200, headers: { 'Content-Type': 'application/json' } })))

const alumno: AlumnoDelInforme = {
  memberId: 1,
  userId: 'u1',
  displayName: 'Ana Pérez',
  isVerified: true,
  joinedAt: '2026-12-01',
  attemptCount: 1,
  tareasHechas: 1,
  ejerciciosPractica: 0,
  averageScore: 7,
  bestScore: 8,
  passedCount: 1,
  lastAttemptAt: '2026-12-20T15:00:00.000Z',
  weakTopics: [],
}

describe('EQB19.1 · Alumnos', () => {
  const dibujar = (modo: object, alumnos: AlumnoDelInforme[] = [alumno]) =>
    render(
      <PlanillaDelGrupo grupoId={4} nombreDelGrupo="Álgebra" codigo="XYZ789" alumnos={alumnos} otrosGrupos={[{ id: 9, name: 'Otro', member_count: 2 }]} alCambiar={() => {}} cerrado {...modo} />,
    )

  it.each([
    ['sin', 'El grupo está cerrado', 'Traer alumnos de otro grupo', '¿Quitar a Ana Pérez del grupo?', 'Sí, quitarlo del grupo'],
    ['curso', 'El curso está cerrado', 'Traer alumnos de otro curso', '¿Quitar a Ana Pérez del curso?', 'Sí, quitarlo del curso'],
    ['particular', 'La materia está cerrada', 'Traer alumnos de otra materia', '¿Quitar a Ana Pérez de la materia?', 'Sí, quitarlo'],
  ] as const)('%s: vacío cerrado, traer y quitar', async (modo, cerrado, traer, pregunta, si) => {
    const vacia = dibujar(MODOS[modo], [])
    expect(texto()).toContain(cerrado)
    await userEvent.click(screen.getByRole('button', { name: traer }))
    expect(screen.getByRole('dialog').textContent).toContain(modo === 'sin' ? 'De qué grupo' : modo === 'curso' ? 'De qué curso' : 'De qué materia')
    if (modo !== 'sin') expect(screen.getByRole('dialog').textContent).not.toMatch(/grupo/i)
    vacia.unmount()

    dibujar(MODOS[modo])
    await userEvent.click(screen.getByRole('button', { name: 'Quitar a Ana Pérez' }))
    expect(screen.getByRole('dialog').textContent).toContain(pregunta)
    expect(screen.getByRole('button', { name: si })).toBeTruthy()
    if (modo !== 'sin') expect(texto()).not.toMatch(/grupo/i)
  })

  it('con curso, un nombre con «grupo» no se cambia', async () => {
    dibujar(MODOS.curso, [{ ...alumno, displayName: 'Ana (grupo B)' }])
    await userEvent.click(screen.getByRole('button', { name: 'Quitar a Ana (grupo B)' }))
    expect(screen.getByRole('dialog').textContent).toContain('¿Quitar a Ana (grupo B) del curso?')
  })
})

describe('EQB19.1 · Temas', () => {
  it.each([
    ['sin', 'Cómo le fue al grupo por tema', 'El grupo está cerrado'],
    ['curso', 'Cómo le fue al curso por tema', 'El curso está cerrado'],
    ['particular', 'Cómo les fue a tus alumnos por tema', 'La materia está cerrada'],
  ] as const)('%s', (modo, titulo, cerrado) => {
    const vacia = render(<TemasDelGrupo temas={[]} cerrado {...MODOS[modo]} />)
    expect(screen.getByRole('heading', { level: 2, name: titulo })).toBeTruthy()
    expect(texto()).toContain(cerrado)
    vacia.unmount()

    render(<TemasDelGrupo temas={[]} {...MODOS[modo]} />)
    if (modo !== 'sin') expect(texto()).not.toMatch(/grupo/i)
    else expect(texto()).toMatch(/respuestas del grupo/)
  })
})

describe('EQB19.1 · Diagnósticos', () => {
  const diagnostico = {
    id: 1,
    modo: 'integral' as const,
    creadoEl: '2026-12-01T12:00:00.000Z',
    cuestionarios: [],
    temas: [],
    estado: 'abierto' as const,
    alumnos: [],
    rindieron: 0,
    noRindieron: 0,
  }

  it.each([
    ['sin', 'El grupo está cerrado', 'Todavía no hay alumnos en el grupo.'],
    ['curso', 'El curso está cerrado', 'Todavía no hay alumnos en el curso.'],
    ['particular', 'La materia está cerrada', 'Todavía no hay alumnos.'],
  ] as const)('%s', (modo, cerrado, sinAlumnos) => {
    const vacia = render(<DiagnosticosDelGrupo grupoId={4} diagnosticos={[]} alCambiar={() => {}} cerrado {...MODOS[modo]} />)
    expect(texto()).toContain(cerrado)
    vacia.unmount()

    render(<DiagnosticosDelGrupo grupoId={4} diagnosticos={[diagnostico]} alCambiar={() => {}} {...MODOS[modo]} />)
    expect(screen.getByText(sinAlumnos)).toBeTruthy()
  })
})

describe('EQB19.1 · avisos sobre las pestañas', () => {
  it.each([
    ['sin', 'Tu grupo llegó al tope', 'Tu grupo lleva 8 de 10', 'tareas de este grupo'],
    ['curso', 'Tu curso llegó al tope', 'Tu curso lleva 8 de 10', 'tareas de este curso'],
    ['particular', 'El link de la materia llegó al tope', 'El link de la materia lleva 8 de 10', 'tareas de esta materia'],
  ] as const)('%s: invitados y reportes', async (modo, lleno, cerca, reportes) => {
    render(<AvisoDeInvitados nuevos={10} tope={10} {...MODOS[modo]} />)
    render(<AvisoDeInvitados nuevos={8} tope={10} {...MODOS[modo]} />)
    expect(texto()).toContain(lleno)
    expect(texto()).toContain(cerca)

    responder({ reportes: [{ id: 1, texto: 'Está mal', dondeQuedo: { preguntaIndice: null, cuestionario: null, cuestionarioId: null }, pregunta: null }] })
    render(<ReportesDelGrupo grupoId={4} {...MODOS[modo]} />)
    await waitFor(() => expect(texto()).toContain(reportes))
  })

  it.each([
    ['sin', 'erró el grupo cuando'],
    ['curso', 'erró el curso cuando'],
    ['particular', 'erraron tus alumnos cuando'],
  ] as const)('%s: «Las que más erraron»', async (modo, vacio) => {
    responder({ preguntas: [] })
    render(<PreguntasDeLaTarea grupoId={4} tareaId={5} {...MODOS[modo]} />)
    await waitFor(() => expect(texto()).toContain(vacio))
  })
})
