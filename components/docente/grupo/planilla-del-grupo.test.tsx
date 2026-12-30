// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PlanillaDelGrupo } from './planilla-del-grupo'
import type { AlumnoDelInforme } from './use-informe-del-grupo'
import { CONFIRMAR, PAGINA_DEL_GRUPO } from '@/lib/textos'

/**
 * M4. La planilla del grupo se ordena tocando el encabezado, se filtra con la
 * búsqueda y los chips, guarda todo en la URL, y el CSV baja lo que se ve.
 */
let consulta = new URLSearchParams()
const replace = vi.fn((url: string) => {
  consulta = new URLSearchParams(url.split('?')[1] ?? '')
})
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => '/teacher/grupos/4',
  useSearchParams: () => consulta,
}))
vi.mock('@/components/classroom-student-dialog', () => ({ ClassroomStudentDialog: () => null }))

const alumno = (memberId: number, displayName: string, a: Partial<AlumnoDelInforme> = {}): AlumnoDelInforme => ({
  memberId,
  userId: `u${memberId}`,
  displayName,
  isVerified: false,
  joinedAt: '2026-11-01',
  attemptCount: 1,
  tareasHechas: 1,
  ejerciciosPractica: 0,
  averageScore: 7,
  bestScore: 8,
  passedCount: 1,
  lastAttemptAt: '2026-11-20T15:00:00.000Z',
  weakTopics: [],
  ...a,
})

const alumnos = [
  alumno(1, 'clarita Zolorza', { averageScore: 5.5, weakTopics: [{ topicName: 'Inecuaciones', correct: 1, total: 3, accuracy: 0.33 }] }),
  alumno(2, 'Bruno Quiroga', { averageScore: 9 }),
  alumno(3, 'Ana Pérez', { attemptCount: 0, tareasHechas: 0, averageScore: null, bestScore: null, lastAttemptAt: null }),
]

function dibujar() {
  return render(
    <PlanillaDelGrupo grupoId={4} nombreDelGrupo="Grupo 4" codigo="XYZ789" alumnos={alumnos} otrosGrupos={[]} alCambiar={() => {}} />,
  )
}

const nombresEnOrden = () =>
  within(screen.getByRole('table'))
    .getAllByRole('rowheader')
    .map((celda) => celda.textContent?.replace(PAGINA_DEL_GRUPO.planilla.sinVerificar, '').trim())

beforeEach(() => {
  consulta = new URLSearchParams()
  replace.mockClear()
})
afterEach(cleanup)

describe('planilla del grupo', () => {
  it('arranca A→Z por apellido', () => {
    dibujar()
    expect(nombresEnOrden()).toEqual(['Ana Pérez', 'Bruno Quiroga', 'clarita Zolorza'])
    expect(screen.getByRole('columnheader', { name: /Alumno/ }).getAttribute('aria-sort')).toBe('ascending')
  })

  it('tocar Promedio de tareas ordena de mayor a menor (vacíos al final) y lo guarda en la URL; otro toque invierte', async () => {
    const { rerender } = dibujar()
    await userEvent.click(screen.getByRole('button', { name: 'Promedio de tareas (de 10): ordenar' }))
    expect(replace).toHaveBeenLastCalledWith('/teacher/grupos/4?orden=promedio', { scroll: false })
    rerender(<PlanillaDelGrupo grupoId={4} nombreDelGrupo="Grupo 4" codigo="XYZ789" alumnos={alumnos} otrosGrupos={[]} alCambiar={() => {}} />)
    expect(nombresEnOrden()).toEqual(['Bruno Quiroga', 'clarita Zolorza', 'Ana Pérez'])
    expect(screen.getByRole('columnheader', { name: /Promedio de tareas/ }).getAttribute('aria-sort')).toBe('descending')

    await userEvent.click(screen.getByRole('button', { name: 'Promedio de tareas (de 10): ordenar' }))
    expect(replace).toHaveBeenLastCalledWith('/teacher/grupos/4?orden=promedio&dir=asc', { scroll: false })
    rerender(<PlanillaDelGrupo grupoId={4} nombreDelGrupo="Grupo 4" codigo="XYZ789" alumnos={alumnos} otrosGrupos={[]} alCambiar={() => {}} />)
    expect(nombresEnOrden()).toEqual(['clarita Zolorza', 'Bruno Quiroga', 'Ana Pérez'])
  })

  it('la URL manda: vuelve con el orden y el filtro aplicados', () => {
    consulta = new URLSearchParams('orden=promedio&filtro=debajo')
    dibujar()
    expect(nombresEnOrden()).toEqual(['clarita Zolorza'])
    expect(screen.getByRole('button', { name: 'Debajo de 6 (1)' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('buscar sin tildes ni mayúsculas', () => {
    consulta = new URLSearchParams('buscar=PEREZ')
    dibujar()
    expect(nombresEnOrden()).toEqual(['Ana Pérez'])
    expect(screen.getByText('Mostrando 1 de 3.')).toBeTruthy()
  })

  it('los chips filtran y dicen cuántos hay', async () => {
    dibujar()
    expect(screen.getByRole('button', { name: 'No respondieron nada (1)' })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Con temas flojos (1)' }))
    expect(replace).toHaveBeenLastCalledWith('/teacher/grupos/4?filtro=flojos', { scroll: false })
  })

  it('el CSV baja lo que se ve, en el orden en que se ve', async () => {
    consulta = new URLSearchParams('orden=promedio&filtro=todos')
    let blob: Blob | null = null
    vi.stubGlobal('URL', { ...URL, createObjectURL: (b: Blob) => ((blob = b), 'blob:x'), revokeObjectURL: () => {} })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    dibujar()
    await userEvent.click(screen.getByRole('button', { name: 'Descargar notas' }))
    const texto = await (blob as unknown as Blob).text()
    const filas = texto.replace('﻿', '').split('\r\n')
    expect(filas.map((f) => f.split(';')[0])).toEqual(['"Alumno"', '"Bruno Quiroga"', '"clarita Zolorza"', '"Ana Pérez"'])
    click.mockRestore()
    vi.unstubAllGlobals()
  })
})

describe('PlanillaDelGrupo — confirmaciones y vacío (AG4, AG5)', () => {
  it('quitar a un alumno pide confirmación y sólo quita al confirmar', async () => {
    const usuario = userEvent.setup()
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ success: true }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    dibujar()
    await usuario.click(screen.getByRole('button', { name: PAGINA_DEL_GRUPO.planilla.quitar('Bruno Quiroga') }))
    expect(screen.getByText(CONFIRMAR.quitarAlumno.titulo('Bruno Quiroga'))).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
    await usuario.click(screen.getByRole('button', { name: CONFIRMAR.quitarAlumno.no }))
    expect(fetchMock).not.toHaveBeenCalled()
    await usuario.click(screen.getByRole('button', { name: PAGINA_DEL_GRUPO.planilla.quitar('Bruno Quiroga') }))
    await usuario.click(screen.getByRole('button', { name: CONFIRMAR.quitarAlumno.si }))
    expect(fetchMock).toHaveBeenCalledWith('/api/teacher/classrooms/4/members/2', { method: 'DELETE' })
    vi.unstubAllGlobals()
  })

  it('sin alumnos: abierto ofrece copiar el link; cerrado explica y no lo ofrece', async () => {
    const vacia = (cerrado: boolean) => (
      <PlanillaDelGrupo grupoId={4} nombreDelGrupo="Grupo 4" codigo="XYZ789" alumnos={[]} otrosGrupos={[]} alCambiar={() => {}} cerrado={cerrado} />
    )
    const { rerender } = render(vacia(false))
    // L59 (K9): aparece cuando se sabe que no es un grupo de un curso del instituto.
    expect(await screen.findByRole('button', { name: PAGINA_DEL_GRUPO.planilla.vacio.copiar })).toBeTruthy()
    rerender(vacia(true))
    expect(screen.queryByRole('button', { name: PAGINA_DEL_GRUPO.planilla.vacio.copiar })).toBeNull()
    expect(screen.getByText(PAGINA_DEL_GRUPO.planilla.vacio.cerrado)).toBeTruthy()
  })

  it('AG2 · cada alumno tiene un link a su ficha que vuelve a este grupo', () => {
    dibujar()
    const href = screen.getByRole('link', { name: PAGINA_DEL_GRUPO.planilla.verFicha('Bruno Quiroga') }).getAttribute('href')!
    const url = new URL(href, 'http://x')
    expect(url.pathname).toBe('/teacher/alumnos/u2')
    expect(url.searchParams.get('volver')).toBe('/teacher/grupos/4')
    expect(url.searchParams.get('grupo')).toBe('Grupo 4')
  })
})

describe('PlanillaDelGrupo · LS118 · el aviso se anuncia en una región que ya estaba', () => {
  it('la región viva existe antes del aviso y el texto entra en el mismo nodo', async () => {
    const usuario = userEvent.setup()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'no' }), { status: 500 })))
    dibujar()
    const region = document.querySelector('[data-anuncio]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
    await usuario.click(screen.getByRole('button', { name: PAGINA_DEL_GRUPO.planilla.quitar('Bruno Quiroga') }))
    await usuario.click(screen.getByRole('button', { name: CONFIRMAR.quitarAlumno.si }))
    await waitFor(() => expect(region.textContent).toBe(CONFIRMAR.quitarAlumno.fallo))
    expect(document.querySelector('[data-anuncio]')).toBe(region)
    vi.unstubAllGlobals()
  })
})

describe('EQB34.1 · la particular y las tareas sueltas', () => {
  const suelta = { id: 7, title: 'Solo de Bruno', questionCount: 5, opensAt: null, dueAt: null, maxAttempts: null, submittedCount: 1, pendingCount: 0, attemptCount: 1, averageScore: 9, individual: true }
  const conSuelta = [alumno(1, 'Ana Pérez'), alumno(2, 'Bruno Quiroga', { notasPorTarea: { '7': 9 } })]
  const conParticular = (particular: boolean) =>
    render(
      <PlanillaDelGrupo grupoId={4} nombreDelGrupo="Álgebra" codigo="XYZ789" alumnos={conSuelta} tareas={[suelta]} otrosGrupos={[]} alCambiar={() => {}} particular={particular} />,
    )

  it('dice dónde se ven y el número de quien hizo una lleva a su ficha', () => {
    conParticular(true)
    expect(screen.getByText(PAGINA_DEL_GRUPO.planilla.sueltasEnPantalla)).toBeTruthy()
    const link = screen.getByRole('link', { name: PAGINA_DEL_GRUPO.planilla.verCuales(1, 'Bruno Quiroga') })
    expect(link.getAttribute('href')).toContain('/teacher/alumnos/u2?')
    expect(screen.queryByRole('link', { name: PAGINA_DEL_GRUPO.planilla.verCuales(1, 'Ana Pérez') })).toBeNull()
  })

  it('curso: ni nota ni link', () => {
    conParticular(false)
    expect(screen.queryByText(PAGINA_DEL_GRUPO.planilla.sueltasEnPantalla)).toBeNull()
    expect(screen.queryByRole('link', { name: PAGINA_DEL_GRUPO.planilla.verCuales(1, 'Bruno Quiroga') })).toBeNull()
  })
})

describe('EQB36.1c · promedio de quien entregó y espera corrección', () => {
  it('la celda dice «Falta corregir» a la vista, no solo en el title', () => {
    render(
      <PlanillaDelGrupo grupoId={4} nombreDelGrupo="Grupo 4" codigo="XYZ789" alumnos={[alumno(1, 'Ana Pérez', { averageScore: null, bestScore: null }), alumno(2, 'Bruno Quiroga', { tareasHechas: 0, averageScore: null, bestScore: null })]} otrosGrupos={[]} alCambiar={() => {}} />,
    )
    const [, ana, bruno] = within(screen.getByRole('table')).getAllByRole('row')
    expect(within(ana).getByText('Falta corregir')).toBeTruthy()
    expect(within(bruno).queryByText('Falta corregir')).toBeNull()
  })
})

describe('EQD6.1 · en la tableta, tarjetas como en el celular', () => {
  it('hasta lg cada alumno es una tarjeta, con sus rótulos y el orden en un selector, sin controles repetidos', () => {
    dibujar()
    const tabla = document.querySelector('table')!
    expect(tabla.className).toContain('not-print:max-xl:block')
    expect(tabla.querySelector('thead')!.className).toContain('not-print:max-xl:hidden')
    const fila = tabla.querySelector('tbody tr')!
    expect(fila.className).toContain('not-print:max-xl:grid')
    expect(fila.getAttribute('role')).toBe('row')
    const T = PAGINA_DEL_GRUPO.planilla
    for (const [i, rotulo] of [T.resueltos, T.promedio, T.mejor, T.practica, T.temasFlojos, T.ultimaActividad].entries()) {
      expect(fila.querySelectorAll('td')[i].textContent).toContain(rotulo)
    }
    const orden = screen.getByRole('combobox', { name: PAGINA_DEL_GRUPO.tareas.planilla.ordenarPor })
    expect(orden.parentElement!.className).toContain('xl:hidden')
    expect(screen.getAllByRole('button', { name: /^Ver todo lo de|Quitar/ }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: T.quitar('Ana Pérez') })).toHaveLength(1)
    fireEvent.change(orden, { target: { value: 'promedio|desc' } })
    expect(replace).toHaveBeenLastCalledWith(expect.stringContaining('orden=promedio'), expect.anything())
  })
})

describe('EQD6.1 · la planilla del curso en papel', () => {
  it('sin tope de alto ni recorte, sin la columna de acciones y con las celdas partiendo renglón', () => {
    dibujar()
    const marco = document.querySelector('[data-desplazable]')!
    expect(marco.className).toContain('print:max-h-none')
    expect(marco.className).toContain('print:overflow-visible')
    const seccion = document.querySelector('section')!
    expect(seccion.className).toContain('print:overflow-visible')
    expect(seccion.className).toContain('print:[&_[data-hay-mas]]:hidden')
    const tabla = document.querySelector('table')!
    for (const clase of ['print:min-w-0', 'print:[&_*]:whitespace-normal', 'print:[&_th]:static']) expect(tabla.className).toContain(clase)
    expect(tabla.querySelector('thead th:last-child')!.className).toContain('print:hidden')
    expect(tabla.querySelector('tbody tr:not([data-fila-pendiente]) td:last-child')!.className).toContain('print:hidden')
  })
})
