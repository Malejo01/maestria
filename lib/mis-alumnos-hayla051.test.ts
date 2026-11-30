import { beforeEach, describe, expect, it, vi } from 'vitest'

// Un doble de la base que contesta «sin filas» a todo: lo que se mira es hayLa051.
const { sqlMock, tieneLa051, programas } = vi.hoisted(() => ({
  programas: { filas: [] as unknown[] },
  sqlMock: vi.fn(async (partes: TemplateStringsArray) =>
    partes.join('?').includes('sin_programa') ? programas.filas : ([] as unknown[]),
  ),
  tieneLa051: vi.fn(),
}))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/preparacion-server', () => ({ tieneLa051, preparacionDeFila: () => null }))
vi.mock('@/lib/fichas-server', () => ({
  leerResumenDeFichas: async () => new Map(),
  faltaLa027: () => false,
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { captureRouteFailure } from '@/lib/observability'
import { leerMisAlumnos } from './alumnos-docente-server'

beforeEach(() => {
  vi.clearAllMocks()
  programas.filas = []
})

describe('leerMisAlumnos · hayLa051 (AE2)', () => {
  it('con la 051: hayLa051 true', async () => {
    tieneLa051.mockResolvedValue(true)
    expect((await leerMisAlumnos('docente')).hayLa051).toBe(true)
  })

  it('sin la 051: hayLa051 false', async () => {
    tieneLa051.mockResolvedValue(false)
    expect((await leerMisAlumnos('docente')).hayLa051).toBe(false)
  })

  it('si la detección de la 051 tira un error, el listado igual se arma con hayLa051 false', async () => {
    tieneLa051.mockRejectedValue(new Error('conexión caída'))
    const lista = await leerMisAlumnos('docente')
    expect(lista.hayLa051).toBe(false)
    expect(lista.alumnos).toEqual([])
    expect(captureRouteFailure).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ operation: 'leerHayLa051' }))
  })
})

describe('leerMisAlumnos · materias con pendiente (AE3)', () => {
  it('una materia sin unidades viene pendiente; una con unidades, no', async () => {
    tieneLa051.mockResolvedValue(true)
    programas.filas = [
      { id: 1, subject_name: 'Matemática', nivel: 'Secundario', grado: '3er Año', sin_programa: false },
      { id: 2, subject_name: 'Física', nivel: 'Secundario', grado: '3er Año', sin_programa: true },
    ]
    const { materias } = await leerMisAlumnos('docente')
    expect(materias.map((m) => [m.nombre, m.pendiente])).toEqual([
      ['Matemática', false],
      ['Física', true],
    ])
  })

  it('sin docente con materias: lista vacía; un valor que no es true no cuenta como pendiente', async () => {
    tieneLa051.mockResolvedValue(true)
    expect((await leerMisAlumnos('docente')).materias).toEqual([])
    programas.filas = [{ id: 3, subject_name: 'Lengua', nivel: null, grado: null, sin_programa: null }]
    expect((await leerMisAlumnos('docente')).materias[0].pendiente).toBe(false)
  })

  it('la consulta calcula «sin programa» sobre las unidades del programa', async () => {
    tieneLa051.mockResolvedValue(true)
    await leerMisAlumnos('docente')
    const consulta = sqlMock.mock.calls.map(([p]) => (p as TemplateStringsArray).join('?')).find((q) => q.includes('sin_programa')) ?? ''
    expect(consulta).toContain('jsonb_array_length(units) = 0')
    expect(consulta).toContain('FROM teacher_programs')
  })
})
