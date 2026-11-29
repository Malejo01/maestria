import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, leerMisAlumnos, leerMiembros } = vi.hoisted(() => ({
  sqlMock: vi.fn(async () => [] as unknown[]),
  leerMisAlumnos: vi.fn(),
  leerMiembros: vi.fn(),
}))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/alumnos-docente-server', () => ({ leerMisAlumnos, leerMiembros }))

import { leerEstaSemana } from './esta-semana-server'

const FISICA = { id: 2, nombre: 'Física' }
const MATE = { id: 1, nombre: 'Matemática' }

const alumno = (userId: string | null, nombre: string, materias: { id: number; nombre: string }[]) => ({
  userId,
  nombre,
  materias,
  temaMasFlojo: null,
})

function listado(alumnos: ReturnType<typeof alumno>[], pendientes: number[]) {
  return {
    alumnos,
    materias: [MATE, FISICA].map((m) => ({ ...m, nivel: null, grado: null, pendiente: pendientes.includes(m.id) })),
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  leerMiembros.mockResolvedValue([])
})

describe('leerEstaSemana (AE3) · programaPendiente', () => {
  it('sin ninguna materia pendiente: null', async () => {
    leerMisAlumnos.mockResolvedValue(listado([alumno('ana', 'Ana', [MATE, FISICA])], []))
    expect((await leerEstaSemana('docente')).programaPendiente).toBeNull()
  })

  it('con una materia pendiente de un alumno: su id y nombre', async () => {
    leerMisAlumnos.mockResolvedValue(listado([alumno('ana', 'Ana', [MATE, FISICA])], [2]))
    expect((await leerEstaSemana('docente')).programaPendiente).toEqual({ materiaId: 2, nombre: 'Física' })
  })

  it('una materia pendiente que ningún alumno tiene no dispara el aviso', async () => {
    leerMisAlumnos.mockResolvedValue(listado([alumno('ana', 'Ana', [MATE])], [2]))
    expect((await leerEstaSemana('docente')).programaPendiente).toBeNull()
  })

  it('un alumno de ejemplo no la dispara; uno real después de él, sí', async () => {
    leerMiembros.mockResolvedValue([{ userId: 'ejemplo1', ejemplo: true }])
    leerMisAlumnos.mockResolvedValue(listado([alumno('ejemplo1', 'Alumna de ejemplo', [FISICA])], [2]))
    expect((await leerEstaSemana('docente')).programaPendiente).toBeNull()

    leerMisAlumnos.mockResolvedValue(
      listado([alumno('ejemplo1', 'Alumna de ejemplo', [FISICA]), alumno('juan', 'Juan', [FISICA])], [2]),
    )
    expect((await leerEstaSemana('docente')).programaPendiente).toEqual({ materiaId: 2, nombre: 'Física' })
  })

  it('una invitación sin userId (alumno que todavía no entró) cuenta', async () => {
    leerMisAlumnos.mockResolvedValue(listado([alumno(null, 'Juan', [FISICA])], [2]))
    expect((await leerEstaSemana('docente')).programaPendiente).toEqual({ materiaId: 2, nombre: 'Física' })
  })

  it('sin alumnos: null, y el resto del resultado sigue', async () => {
    leerMisAlumnos.mockResolvedValue(listado([], [2]))
    const r = await leerEstaSemana('docente')
    expect(r.programaPendiente).toBeNull()
    expect(r.ultimaTarea).toBeNull()
    expect(r.resumen).toBeDefined()
  })
})
