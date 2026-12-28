import { describe, expect, it } from 'vitest'
import { destinoDeVerQuien, filtroDeRevision, filtrarPorIntentos, urlDeRevisionDelAlumno, urlDeVerQuien, nombresQueFaltan, urlDeLaFicha } from '@/lib/revision-del-alumno'

describe('CE5 · urlDeRevisionDelAlumno', () => {
  it('lleva a la revisión con el alumno y la tarea', () => {
    expect(urlDeRevisionDelAlumno('u_1', 42)).toBe('/teacher/correcciones?alumno=u_1&tarea=42')
  })
  it('L15-a · sin tarea, todo lo del alumno', () => {
    expect(urlDeRevisionDelAlumno('a b')).toBe('/teacher/correcciones?alumno=a%20b')
  })
  it('codifica el id del alumno', () => {
    expect(urlDeRevisionDelAlumno('a b', 3)).toBe('/teacher/correcciones?alumno=a%20b&tarea=3')
  })
})

describe('CE5 · filtroDeRevision', () => {
  it('lee alumno y tarea válidos', () => {
    expect(filtroDeRevision({ alumno: 'u_1', tarea: '42' })).toEqual({ alumnoId: 'u_1', asignacionId: 42 })
  })
  it('L15-a · con solo el alumno, filtra todas sus tareas', () => {
    expect(filtroDeRevision({ alumno: 'u_1' })).toEqual({ alumnoId: 'u_1', asignacionId: null })
  })
  it('L15-a · una tarea sin alumno no filtra', () => {
    expect(filtroDeRevision({ tarea: '4' })).toBeNull()
  })
  it('sin nada, no hay filtro', () => {
    expect(filtroDeRevision({})).toBeNull()
  })
  it('basura en la URL no abre otra cosa: sin filtro válido, null', () => {
    expect(filtroDeRevision({ alumno: 'u_1', tarea: 'abc' })).toBeNull()
    expect(filtroDeRevision({ alumno: '', tarea: '4' })).toBeNull()
  })
})

describe('CE5 · filtrarPorIntentos', () => {
  it('deja solo lo de los intentos pedidos', () => {
    const cosas = [{ intentoId: 1 }, { intentoId: 2 }, { intentoId: 3 }]
    expect(filtrarPorIntentos(cosas, new Set([2, 3]))).toEqual([{ intentoId: 2 }, { intentoId: 3 }])
    expect(filtrarPorIntentos(cosas, new Set())).toEqual([])
  })
})

describe('CE5 · urlDeVerQuien', () => {
  it('abre el grupo en la pestaña de tareas con la tarea abierta', () => {
    expect(urlDeVerQuien(7, 99)).toBe('/teacher/grupos/7?tarea=99&pesta%C3%B1a=tareas')
  })
})

describe('CE5 · nombresQueFaltan', () => {
  it('con pocos, todos; con más, el tope y «y N más»', () => {
    expect(nombresQueFaltan(['Ana', 'Bruno'], 3)).toEqual({ nombres: ['Ana', 'Bruno'], mas: 0 })
    expect(nombresQueFaltan(['Ana', 'Bruno', 'Carla', 'Dario', 'Eva'], 3)).toEqual({ nombres: ['Ana', 'Bruno', 'Carla'], mas: 2 })
  })
})

describe('CE5 · destinoDeVerQuien', () => {
  const e = (grupoId: number, tareaId: number) => ({ grupoId, tareaId })
  it('una sola tarea (aunque entregue más de uno): la abre', () => {
    expect(destinoDeVerQuien([e(7, 99), e(7, 99)])).toEqual({ grupoId: 7, tareaId: 99 })
  })
  it('tareas distintas en un grupo: el grupo en Tareas, sin abrir ninguna', () => {
    expect(destinoDeVerQuien([e(7, 99), e(7, 100)])).toEqual({ grupoId: 7, tareaId: null })
    expect(urlDeVerQuien(7, null)).toBe('/teacher/grupos/7?pesta%C3%B1a=tareas')
  })
  it('en varios grupos o sin nada: sin destino único', () => {
    expect(destinoDeVerQuien([e(7, 99), e(8, 100)])).toBeNull()
    expect(destinoDeVerQuien([])).toBeNull()
  })
})

describe('L17-a · urlDeLaFicha', () => {
  it('lleva a la ficha, con el id escapado', () => {
    expect(urlDeLaFicha('a b/c')).toBe('/teacher/alumnos/a%20b%2Fc')
  })
})
