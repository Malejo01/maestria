import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS315b · `grupoDe` y `temasDificilesDe` piden las membresías de ESE alumno (tercer parámetro), no las de todos. Uno ajeno es igual a uno que no existe. */
const { leerMiembros, leerInvitaciones } = vi.hoisted(() => ({
  leerMiembros: vi.fn(async (_docente: string, _grupo?: number | null, userId?: string | null) =>
    [{ userId: 'ana', nombre: 'Ana', grupoId: 1, materiaId: 4, contexto: null }].filter((m) => !userId || m.userId === userId),
  ),
  leerInvitaciones: vi.fn(async () => []),
}))
vi.mock('@/lib/db', () => ({ sql: async () => [] }))
vi.mock('@/lib/alumnos-docente-server', () => ({ leerMiembros, leerInvitaciones }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { grupoDe, temasDificilesDe } from './diagnostico-server'

beforeEach(() => vi.clearAllMocks())

describe('diagnostico-server · membresías por alumno (LS315b)', () => {
  it('grupoDe: un alumno ajeno da null y se pidió filtrado por él', async () => {
    expect(await grupoDe('docente', { userId: 'ajeno' }, null)).toBeNull()
    expect(leerMiembros).toHaveBeenCalledWith('docente', null, 'ajeno')
  })

  it('temasDificilesDe: pide las membresías de ese alumno', async () => {
    await temasDificilesDe('docente', { userId: 'ana' })
    expect(leerMiembros).toHaveBeenCalledWith('docente', null, 'ana')
  })
})
