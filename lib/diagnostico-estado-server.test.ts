import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS334b · La sección Diagnóstico de la ficha: no disponible sin la 027; null si el alumno no está en los grupos del docente; los temas difíciles solo si son de ESA materia. */
const m = vi.hoisted(() => ({
  disponible: vi.fn(),
  dificiles: vi.fn(),
  grupo: vi.fn(),
  resultados: vi.fn(),
  individual: vi.fn(),
}))
vi.mock('@/lib/diagnostico-server', () => ({ diagnosticoDisponible: m.disponible, temasDificilesDe: m.dificiles, grupoDe: m.grupo }))
vi.mock('@/lib/diagnostico-resultados-server', () => ({ leerResultados: m.resultados }))
vi.mock('@/lib/destinatario-server', () => ({ destinatarioDisponible: m.individual }))

import { leerEstadoDelDiagnostico } from './diagnostico-estado-server'
import type { Destino } from '@/lib/fichas-server'

const DESTINO = { userId: 'al-1' } as unknown as Destino
const GRUPO = { classroomId: 4, materiaId: 9, etiqueta: 'Física · 3.º B', unidades: [{ id: 'u1' }] }

beforeEach(() => {
  vi.clearAllMocks()
  m.disponible.mockResolvedValue(true)
  m.dificiles.mockResolvedValue({ materiaId: 9, temas: ['Fuerza'] })
  m.grupo.mockResolvedValue(GRUPO)
  m.resultados.mockResolvedValue([{ id: 1 }])
  m.individual.mockResolvedValue(true)
})

describe('leerEstadoDelDiagnostico', () => {
  it('sin la 027: no disponible, sin leer nada más', async () => {
    m.disponible.mockResolvedValue(false)
    expect(await leerEstadoDelDiagnostico('doc-1', DESTINO)).toEqual({ disponible: false })
    expect(m.dificiles).not.toHaveBeenCalled()
    expect(m.grupo).not.toHaveBeenCalled()
  })

  it('un alumno que no está en los grupos del docente: null (y no se leen resultados)', async () => {
    m.grupo.mockResolvedValue(null)
    expect(await leerEstadoDelDiagnostico('doc-1', DESTINO)).toBeNull()
    expect(m.resultados).not.toHaveBeenCalled()
  })

  it('todo disponible: el grupo, los temas difíciles de esa materia y los diagnósticos con el resultado de ESE alumno', async () => {
    expect(await leerEstadoDelDiagnostico('doc-1', DESTINO)).toEqual({
      disponible: true,
      individualDisponible: true,
      grupo: { classroomId: 4, materiaId: 9, materia: 'Física · 3.º B', unidades: [{ id: 'u1' }] },
      temasDificiles: ['Fuerza'],
      diagnosticos: [{ id: 1 }],
    })
    expect(m.grupo).toHaveBeenCalledWith('doc-1', DESTINO, 9)
    expect(m.resultados).toHaveBeenCalledWith('doc-1', GRUPO, DESTINO)
  })

  it('los temas que le cuestan de OTRA materia no se muestran', async () => {
    m.dificiles.mockResolvedValue({ materiaId: 5, temas: ['Otro'] })
    expect((await leerEstadoDelDiagnostico('doc-1', DESTINO))?.temasDificiles).toEqual([])
  })

  it('sin la 028 no hay diagnóstico individual (el botón queda deshabilitado)', async () => {
    m.individual.mockResolvedValue(false)
    expect((await leerEstadoDelDiagnostico('doc-1', DESTINO))?.individualDisponible).toBe(false)
  })
})
