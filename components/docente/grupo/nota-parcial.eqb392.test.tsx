// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { PlanillaDeTarea } from './planilla-de-tarea'
import { PlanillaDelGrupo, filasDelCsv } from './planilla-del-grupo'
import type { AlumnoDelInforme, TareaDelInforme } from './use-informe-del-grupo'
import { armarCsv } from '@/lib/csv-seguro'
import { olvidarLecturas } from '@/lib/pedir-json'
import { PAGINA_DEL_GRUPO } from '@/lib/textos'

/** EQB39.2 · Una nota con respuestas pendientes se marca como parcial. Datos ficticios. */
const csv = vi.hoisted(() => ({ filas: [] as string[][] }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/teacher/grupos/4',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('./en-vivo', () => ({ EnVivo: () => null }))
vi.mock('./preguntas-de-la-tarea', () => ({ PreguntasDeLaTarea: () => null }))
vi.mock('@/components/classroom-student-dialog', () => ({ ClassroomStudentDialog: () => null }))
vi.mock('./planilla-del-grupo', async (original) => ({
  ...(await original<typeof import('./planilla-del-grupo')>()),
  descargarCsv: (_: string, filas: string[][]) => { csv.filas = filas },
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  olvidarLecturas()
})

const fila = (memberId: number, nombre: string, extra: Record<string, unknown>) => ({ memberId, userId: `u${memberId}`, nombre, verificado: false, intentos: 1, mejor: 10, promedio: 10, ultimo: null, ...extra })

describe('«Quién hizo»', () => {
  const dibujar = async (alumnos: unknown[]) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ alumnos, invitados: [] }))))
    render(<PlanillaDeTarea grupoId={4} tareaId={9} titulo="Tarea" />)
    await screen.findByRole('table')
  }

  it('marca la nota parcial y lleva a sus respuestas; la completa queda igual', async () => {
    await dibujar([fila(1, 'Ana Prueba', { porCorregir: 2 }), fila(2, 'Beto Prueba', {})])
    const link = screen.getByRole('link', { name: 'falta 2 por corregir'.replace('falta', 'faltan') + ': ir a las respuestas de Ana Prueba' })
    expect(link.textContent).toBe('faltan 2 por corregir')
    expect(link.getAttribute('href')).toContain('u1')
    expect(screen.getAllByText(/por corregir/)).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: PAGINA_DEL_GRUPO.tareas.planilla.descargar }))
    expect(csv.filas[0].at(-1)).toBe('Por corregir')
    expect(csv.filas.slice(1).map((f) => f.at(-1))).toEqual(['2', ''])
  })

  it('sin pendientes el CSV no cambia', async () => {
    await dibujar([fila(1, 'Ana Prueba', {})])
    fireEvent.click(screen.getByRole('button', { name: PAGINA_DEL_GRUPO.tareas.planilla.descargar }))
    expect(csv.filas[0]).toEqual([...PAGINA_DEL_GRUPO.tareas.planilla.columnas])
  })
})

describe('planilla del grupo', () => {
  const tarea = (id: number, title: string): TareaDelInforme => ({ id, title, questionCount: 5, opensAt: null, dueAt: null, maxAttempts: null, submittedCount: 0, pendingCount: 0, attemptCount: 0, averageScore: null })
  const alumno = (nombre: string, extra: Partial<AlumnoDelInforme> = {}): AlumnoDelInforme => ({
    memberId: nombre.length, userId: nombre, displayName: nombre, isVerified: true, joinedAt: '', attemptCount: 1,
    averageScore: 10, bestScore: 10, passedCount: 1, tareasHechas: 1, ejerciciosPractica: 0, lastAttemptAt: null, weakTopics: [], notasPorTarea: { '1': 10 }, ...extra,
  })
  const ana = alumno('Ana', { porCorregirPorTarea: { '1': 2, '99': 5 } })

  it('el promedio y la mejor llevan la marca, contando solo las tareas que promedian', () => {
    render(<PlanillaDelGrupo grupoId={4} nombreDelGrupo="3.º A" codigo="XYZ789" alumnos={[ana, alumno('Beto')]} tareas={[tarea(1, 'Fracciones')]} otrosGrupos={[]} alCambiar={() => {}} />)
    const tabla = within(screen.getByRole('table'))
    expect(tabla.getAllByText('faltan 2 por corregir')).toHaveLength(2)
    expect(tabla.queryByText(/faltan [57]/)).toBeNull()
  })

  it('el CSV suma una columna al final que dice en qué tarea, sin correr las otras ni abrir fórmulas', () => {
    const filas = filasDelCsv([ana, alumno('Beto')], [tarea(1, '=HYPERLINK()')])
    expect(filas[0].slice(-2)).toEqual(['=HYPERLINK()', 'Por corregir'])
    expect(filas[1].slice(-2)).toEqual(['10', '=HYPERLINK(): 2'])
    expect(filas[2].at(-1)).toBe('')
    expect(armarCsv(filas)).not.toMatch(/(^|[;,])"?=HYPERLINK/m)
  })

  it('sin pendientes el CSV no cambia', () => {
    expect(filasDelCsv([alumno('Beto')], [tarea(1, 'Fracciones')])[0].at(-1)).toBe('Fracciones')
  })
})

describe('EQB39.2 · «No la hicieron (1)» y «Quién falta (2)»: el texto dice que la diferencia no entró', () => {
  const resumen = async (estadoDisponible: boolean) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      alumnos: [fila(1, 'Ana Prueba', {}), fila(2, 'Beto Prueba', { intentos: 0, mejor: null, promedio: null })],
      invitados: [{ nombre: 'Lucía Prueba' }], estadoDisponible,
    }))))
    const { container } = render(<PlanillaDeTarea grupoId={4} tareaId={9} titulo="Tarea" />)
    await screen.findByRole('table')
    expect(screen.getByRole('button', { name: PAGINA_DEL_GRUPO.tareas.planilla.filtros.nada(1) })).toBeTruthy()
    return container.querySelector('[data-faltan-resumen]')!.textContent
  }

  it('con «En vivo», separa a quien no entró', async () => {
    expect(await resumen(true)).toBe('Quién falta (2): 1 no la abrió y 1 todavía no entró.')
  })
  it('sin «En vivo», también', async () => {
    expect(await resumen(false)).toBe('Quién falta (2): 1 no la hizo y 1 todavía no entró.')
  })
})

describe('EQB40.1 · «Quién falta» sin el dato de estado: el desglose suma', () => {
  it('dice cuántos no la hicieron y cuántos no entraron', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      alumnos: [1, 2, 3].map((n) => fila(n, 'Alumno ' + n, { intentos: 0, mejor: null, promedio: null })),
      invitados: [{ nombre: 'Lucía' }, { nombre: 'Dana' }], estadoDisponible: false,
    }))))
    const { container } = render(<PlanillaDeTarea grupoId={4} tareaId={9} titulo="Tarea" />)
    await screen.findByRole('table')
    expect(container.querySelector('[data-faltan-resumen]')!.textContent).toBe('Quién falta (5): 3 no la hicieron y 2 todavía no entraron.')
  })
})

describe('EQB40.1 · bajo la planilla se dice el mínimo para un tema flojo', () => {
  it('está a la vista', () => {
    render(<PlanillaDelGrupo grupoId={4} nombreDelGrupo="3.º A" codigo="XYZ789" alumnos={[{ memberId: 1, userId: 'a', displayName: 'Ana', isVerified: true, joinedAt: '', attemptCount: 0, averageScore: null, bestScore: null, passedCount: 0, lastAttemptAt: null, weakTopics: [] }]} otrosGrupos={[]} alCambiar={() => {}} />)
    expect(screen.getByText('Un tema aparece como flojo con 3 respuestas o más.')).toBeTruthy()
  })
})

describe('EQB40.1b · el CSV de «Quién hizo» marca el promedio parcial', () => {
  const descargar = async (alumnos: unknown[]) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ alumnos, invitados: [] }))))
    render(<PlanillaDeTarea grupoId={4} tareaId={9} titulo="Tarea" />)
    await screen.findByRole('table')
    fireEvent.click(screen.getByRole('button', { name: PAGINA_DEL_GRUPO.tareas.planilla.descargar }))
    return csv.filas
  }

  it('con la mejor ya firme, la columna del promedio dice lo que falta', async () => {
    const filas = await descargar([fila(1, 'Ana Prueba', { porCorregirDelPromedio: 2 }), fila(2, 'Beto Prueba', {})])
    expect(filas[0].at(-1)).toBe('Por corregir en el promedio')
    expect(filas[0]).not.toContain('Por corregir')
    expect(filas.slice(1).map((f) => f.at(-1))).toEqual(['2', ''])
  })
})
