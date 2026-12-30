// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { PlanillaDelGrupo, filasDelGrupo, filasDelCsv } from './planilla-del-grupo'
import type { AlumnoDelInforme } from './use-informe-del-grupo'
import { MIS_ALUMNOS, ONBOARDING_DOCENTE, PAGINA_DEL_GRUPO } from '@/lib/textos'

/** EQB27.3 · Los invitados que todavía no entraron se listan en la tabla del curso y cuentan como en el título. */
let consulta = new URLSearchParams()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/teacher/grupos/4',
  useSearchParams: () => consulta,
}))
vi.mock('@/components/classroom-student-dialog', () => ({ ClassroomStudentDialog: () => null }))

const T = PAGINA_DEL_GRUPO.planilla
const entro: AlumnoDelInforme = {
  memberId: 1,
  userId: 'u1',
  displayName: 'Carla Prueba',
  isVerified: false,
  joinedAt: '2026-12-01',
  attemptCount: 0,
  averageScore: null,
  bestScore: null,
  passedCount: 0,
  lastAttemptAt: null,
  weakTopics: [],
}
const invitados = [
  { id: 1351, nombre: 'Ana Prueba' },
  { id: 1352, nombre: 'Bruno Prueba' },
]

const dibujar = (alumnos: AlumnoDelInforme[], cerrado = false) =>
  render(
    <PlanillaDelGrupo grupoId={4} nombreDelGrupo="3.º A" codigo="XYZ789" alumnos={alumnos} invitados={invitados} otrosGrupos={[]} alCambiar={() => {}} cerrado={cerrado} />,
  )

beforeEach(() => {
  consulta = new URLSearchParams()
})
afterEach(cleanup)

describe('planilla del grupo · invitados', () => {
  it('sin nadie adentro, lista los invitados con su estado y las acciones del link', () => {
    dibujar([])
    expect(screen.queryByText(T.vacio.titulo)).toBeNull()
    const tabla = within(screen.getByRole('table'))
    expect(tabla.getAllByRole('rowheader')).toHaveLength(2)
    expect(tabla.getByText('Ana Prueba')).toBeTruthy()
    expect(tabla.getAllByText(MIS_ALUMNOS.todaviaNoEntro)).toHaveLength(2)
    expect(tabla.getAllByRole('button', { name: new RegExp(ONBOARDING_DOCENTE.link.copiar) })).toHaveLength(2)
    expect(tabla.getAllByText(ONBOARDING_DOCENTE.link.whatsApp)).toHaveLength(2)
    expect(screen.getByRole('button', { name: T.filtros.todos(2) })).toBeTruthy()
  })

  it('con uno adentro, «Todos (n)» cuenta a los tres', () => {
    dibujar([entro])
    expect(within(screen.getByRole('table')).getAllByRole('rowheader')).toHaveLength(3)
    expect(screen.getByRole('button', { name: T.filtros.todos(3) })).toBeTruthy()
  })

  it('con el grupo cerrado se listan sin ofrecer el link', () => {
    dibujar([], true)
    expect(within(screen.getByRole('table')).getAllByRole('rowheader')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: new RegExp(ONBOARDING_DOCENTE.link.copiar) })).toBeNull()
  })

  it('«No respondieron nada» no cuenta a quien sí respondió (un diagnóstico), igual que «Sin actividad»', () => {
    dibujar([{ ...entro, attemptCount: 1 }])
    expect(screen.getByRole('button', { name: T.filtros.nada(2) })).toBeTruthy()
  })

  it('el CSV dice «Todavía no entró» y deja vacías las columnas de números', () => {
    const filas = filasDelGrupo([entro], invitados)
    expect(filas).toHaveLength(3)
    const csv = filasDelCsv(filas.map((f) => f.alumno))
    expect(csv.map((f) => f[0])).toEqual([T.columnas[0], 'Carla Prueba', 'Ana Prueba', 'Bruno Prueba'])
    expect(csv[2]).toEqual(['Ana Prueba', MIS_ALUMNOS.todaviaNoEntro, ...Array(T.columnas.length - 2).fill('')])
  })
})

/** EQB28.2 · Vacío de un curso cuyo link no recibe. */
describe('PlanillaDelGrupo · sin alumnos y sin recibir por link', () => {
  const vacia = (sinLink: boolean) =>
    render(<PlanillaDelGrupo grupoId={4} nombreDelGrupo="3.º B" codigo="XYZ789" alumnos={[]} otrosGrupos={[]} alCambiar={() => {}} sinLink={sinLink} />)

  it('no pide compartir el link, y el aviso queda solo en la cabecera', () => {
    vacia(true)
    expect(screen.getByText(PAGINA_DEL_GRUPO.planilla.vacio.detalleSinLink)).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Ver los planes' })).toBeNull()
    expect(screen.queryByRole('button', { name: PAGINA_DEL_GRUPO.planilla.vacio.copiar })).toBeNull()
    expect(screen.queryByText(PAGINA_DEL_GRUPO.planilla.vacio.detalle('XYZ789'))).toBeNull()
  })

  it('el que recibe, como antes', async () => {
    vacia(false)
    expect(await screen.findByRole('button', { name: PAGINA_DEL_GRUPO.planilla.vacio.copiar })).toBeTruthy()
  })
})
