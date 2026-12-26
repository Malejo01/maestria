import { beforeEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.fn()
vi.mock('@/lib/db', () => ({ sql: (...args: unknown[]) => sqlMock(...args) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cerrarCursosDeLosProgramas: vi.fn() }))

import { olvidarLa081 } from '@/lib/instituciones-calendario-server'
import { obtenerInstitucion } from '@/lib/portal-institucion-server'

const CAL = [{ tipo: 'mesa', nombre: 'Mesa de febrero', desde: '2027-02-08', hasta: '2027-03-12' }]
const FILA = { id: 3, nombre: 'Instituto Demo', slug: 'instituto-demo', descripcion: '', portal_activo: false, carreras: [], programas: 0, publicados: 0 }

beforeEach(() => {
  sqlMock.mockReset()
  olvidarLa081()
})

describe('COM4b · obtenerInstitucion lee el calendario con la válvula', () => {
  it('con la 081, trae el calendario', async () => {
    sqlMock
      .mockResolvedValueOnce([FILA]) // el instituto
      .mockResolvedValueOnce([]) // los programas
      .mockResolvedValueOnce([{ columna: 1, pases: 'pases_del_instituto' }]) // la válvula
      .mockResolvedValueOnce([{ calendario: CAL }])
    const r = await obtenerInstitucion(3)
    expect(r).toMatchObject({ id: 3, conCalendario: true, calendario: CAL })
  })

  it('sin la 081 (simulado con esFaltaDeMigracion), devuelve calendario [] y conCalendario false', async () => {
    sqlMock
      .mockResolvedValueOnce([FILA])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ columna: 1, pases: 'pases_del_instituto' }])
      .mockRejectedValueOnce(Object.assign(new Error('no existe la columna'), { code: '42703' }))
    const r = await obtenerInstitucion(3)
    expect(r).toMatchObject({ id: 3, conCalendario: false, calendario: [] })
  })

  it('sin la 081 (la válvula dice no), no lee la columna', async () => {
    sqlMock
      .mockResolvedValueOnce([FILA])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ columna: null, pases: null }])
    const r = await obtenerInstitucion(3)
    expect(r).toMatchObject({ conCalendario: false, calendario: [] })
    expect(sqlMock).toHaveBeenCalledTimes(3)
  })
})
