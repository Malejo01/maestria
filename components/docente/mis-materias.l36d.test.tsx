// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MisMaterias } from './mis-materias'
import { usePanelDocente } from './use-panel-docente'
import { useAppStore } from '@/lib/store'
import { ARMAR_TAREA, MIS_MATERIAS, MIS_MATERIAS_ARMAR } from '@/lib/textos'

/** L36-d · C507. Con un filtro puesto y la lista vacía no se dice «no cargaste ninguna». Panel real; datos ficticios. */
// El panel toma la sección de la URL: tiene que acompañar a la del store.
const url = vi.hoisted(() => ({ query: 'seccion=materias' }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(url.query),
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { role: 'DOCENTE' } }, status: 'authenticated' }),
}))
// Solo el asistente de crear recibe `sinAvisoAlCrear`: se muestra con qué valor.
vi.mock('@/components/teacher-subject-wizard', () => ({
  TeacherSubjectWizard: ({ sinAvisoAlCrear }: { sinAvisoAlCrear?: boolean }) =>
    sinAvisoAlCrear === undefined ? null : <output data-testid="asistente">{String(sinAvisoAlCrear)}</output>,
}))
vi.mock('@/components/teacher-onboarding-modal', () => ({ TeacherOnboardingModal: () => null }))
vi.mock('@/components/docente/subir-programa', () => ({ SubirPrograma: () => null }))
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: () => null }))

const SIN_FILTROS = { name: '', level: '', degree: '', mode: '' as const, createdAfter: '' }
const materia = { id: 7, subjectName: 'Materia de Prueba', units: [], created_at: '2026-11-01T00:00:00Z' }
// Dos: con una sola, «Armar» la elige sola y no queda lista.
const dos = [materia, { ...materia, id: 8, subjectName: 'Otra de Prueba' }]

/** Las lecturas de materias que se pidieron. */
let pedidos: string[] = []
/** La lectura sin filtros queda colgada hasta que el test la suelta. */
let soltar: () => void = () => {}

function servidor({ guardadas, colgarSinFiltros = false }: { guardadas: unknown[]; colgarSinFiltros?: boolean }) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (!String(url).startsWith('/api/teacher/programs?')) return new Response(JSON.stringify({ quizzes: [], tareas: [] }))
      pedidos.push(String(url))
      const filtrado = String(url) !== '/api/teacher/programs?'
      if (!filtrado && colgarSinFiltros) await new Promise<void>((resolver) => (soltar = resolver))
      return new Response(JSON.stringify({ programs: filtrado ? [] : guardadas }))
    }),
  )
}

function Pantalla() {
  return <MisMaterias panel={usePanelDocente()} />
}

const enSeccion = (seccion: 'materias' | 'crear') => {
  url.query = seccion === 'crear' ? 'seccion=tareas&armar=1' : 'seccion=materias'
  useAppStore.setState({ teacherSection: seccion })
}

beforeEach(() => {
  url.query = 'seccion=materias'
  pedidos = []
  useAppStore.setState({ teacherPrograms: [], teacherProgramFilters: SIN_FILTROS, teacherSection: 'materias', materiasDelDocente: null })
})
afterEach(async () => {
  soltar()
  cleanup()
  vi.unstubAllGlobals()
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
})

const sinResultados = () => screen.queryByText(MIS_MATERIAS.sinResultados.titulo)
const sinCargar = () => screen.queryByText(MIS_MATERIAS.vacio.titulo)

describe.each(['materias', 'crear'] as const)('L36-d · en «%s»', (seccion) => {
  beforeEach(() => enSeccion(seccion))

  it('se dibuja esa sección', async () => {
    servidor({ guardadas: [] })
    render(<Pantalla />)
    await screen.findByText(MIS_MATERIAS.vacio.titulo)
    expect(screen.queryByText(MIS_MATERIAS_ARMAR.elegiUnaMateria) !== null).toBe(seccion === 'crear')
  })

  it('con un filtro y la lista vacía, dice que ninguna coincide y ofrece sacar los filtros', async () => {
    useAppStore.setState({ teacherProgramFilters: { ...SIN_FILTROS, name: 'zzz-ninguna' } })
    servidor({ guardadas: [materia] })
    render(<Pantalla />)
    expect(await screen.findByText(MIS_MATERIAS.sinResultados.titulo)).toBeTruthy()
    expect(screen.getByRole('button', { name: MIS_MATERIAS.sinResultados.sacar })).toBeTruthy()
    expect(sinCargar()).toBeNull()
  })

  it('sin filtro y con la lista vacía, queda como estaba', async () => {
    servidor({ guardadas: [] })
    render(<Pantalla />)
    expect(await screen.findByText(MIS_MATERIAS.vacio.titulo)).toBeTruthy()
    expect(sinResultados()).toBeNull()
    expect(screen.queryByRole('button', { name: MIS_MATERIAS.sinResultados.sacar })).toBeNull()
  })

  it('«Sacar los filtros» vacía el store, vuelve a pedir sin filtros y mientras tanto no dice que no hay materias', async () => {
    useAppStore.setState({ teacherProgramFilters: { name: 'zzz', level: 'Superior', degree: 'x', mode: 'mixto', createdAfter: '2026-12-01' } })
    servidor({ guardadas: dos, colgarSinFiltros: true })
    render(<Pantalla />)
    await userEvent.click(await screen.findByRole('button', { name: MIS_MATERIAS.sinResultados.sacar }))

    expect(useAppStore.getState().teacherProgramFilters).toEqual(SIN_FILTROS)
    await waitFor(() => expect(pedidos.at(-1)).toBe('/api/teacher/programs?'))
    expect(sinCargar()).toBeNull()
    expect(sinResultados()).toBeNull()

    soltar()
    expect(await screen.findByText('Materia de Prueba')).toBeTruthy()
  })

  it('al sacar los filtros el foco va al título de la sección y ahí se queda cuando llega la lista', async () => {
    useAppStore.setState({ teacherProgramFilters: { ...SIN_FILTROS, name: 'zzz' } })
    servidor({ guardadas: dos, colgarSinFiltros: true })
    render(<Pantalla />)
    await userEvent.click(await screen.findByRole('button', { name: MIS_MATERIAS.sinResultados.sacar }))
    const titulo = () => screen.getByRole('heading', { level: 1, name: seccion === 'materias' ? MIS_MATERIAS_ARMAR.misMaterias : MIS_MATERIAS_ARMAR.elegiUnaMateria })
    await waitFor(() => expect(document.activeElement).toBe(titulo()))

    await waitFor(() => expect(pedidos.at(-1)).toBe('/api/teacher/programs?'))
    soltar()
    await screen.findByText('Materia de Prueba')
    await waitFor(() => expect(document.activeElement).toBe(titulo()))
  })
})

describe('L36-d · el foco en «Armar» con una sola materia', () => {
  it('cuando llega y se elige sola, el foco pasa al título nuevo y no se pierde', async () => {
    enSeccion('crear')
    useAppStore.setState({ teacherProgramFilters: { ...SIN_FILTROS, name: 'zzz' } })
    servidor({ guardadas: [materia], colgarSinFiltros: true })
    render(<Pantalla />)
    await userEvent.click(await screen.findByRole('button', { name: MIS_MATERIAS.sinResultados.sacar }))
    await waitFor(() => expect(pedidos.at(-1)).toBe('/api/teacher/programs?'))
    soltar()
    const titulo = await screen.findByRole('heading', { level: 1, name: ARMAR_TAREA.pasoTemas })
    await waitFor(() => expect(document.activeElement).toBe(titulo))
  })
})

describe('L36-d · un filtro que vacía la lista no la vuelve docente sin materias', () => {
  const conFiltro = async (cuenta: number | null, seccion: 'materias' | 'crear') => {
    enSeccion(seccion)
    useAppStore.setState({ teacherProgramFilters: { ...SIN_FILTROS, name: 'zzz' }, materiasDelDocente: cuenta })
    servidor({ guardadas: [materia] })
    render(<Pantalla />)
    await screen.findByText(MIS_MATERIAS.sinResultados.titulo)
  }
  const recorrido = () => screen.getByRole('button', { name: MIS_MATERIAS.crearMateria }).getAttribute('data-recorrido')

  it.each([
    [1, 'false'],
    [null, 'false'],
    [0, 'true'],
  ])('en «Armar», con %s materias sin filtros, «la primera desde Armar» es %s', async (cuenta, esperado) => {
    await conFiltro(cuenta, 'crear')
    expect(screen.getByTestId('asistente').textContent).toBe(esperado)
  })

  it.each([
    [1, 'crear-materia'],
    [null, 'crear-materia'],
    [0, 'temario'],
  ])('con %s materias sin filtros, el recorrido marca «%s»', async (cuenta, esperado) => {
    await conFiltro(cuenta, 'materias')
    expect(recorrido()).toBe(esperado)
  })
})

describe('L36-d · lo que no filtra la lista', () => {
  it('el tipo de preguntas solo no esconde materias: la lista vacía queda como estaba', async () => {
    useAppStore.setState({ teacherProgramFilters: { ...SIN_FILTROS, mode: 'teorico' } })
    servidor({ guardadas: [] })
    render(<Pantalla />)
    expect(await screen.findByText(MIS_MATERIAS.vacio.titulo)).toBeTruthy()
    expect(sinResultados()).toBeNull()
  })
})
