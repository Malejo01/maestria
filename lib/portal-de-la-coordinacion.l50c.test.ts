import { beforeEach, describe, expect, it, vi } from 'vitest'

/** C605 · Cuándo el portal de un instituto está publicado. */
const { sqlMock, disponible } = vi.hoisted(() => ({ sqlMock: vi.fn(), disponible: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDisponible: disponible }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { portalDeLaCoordinacion } from './portal-de-la-coordinacion-server'

beforeEach(() => {
  vi.clearAllMocks()
  disponible.mockResolvedValue(true)
  sqlMock.mockResolvedValue([{ slug: 'instituto-demo' }])
})

describe('portalDeLaCoordinacion', () => {
  it('prendido: publicado, con su slug y solo el de ese instituto', async () => {
    expect(await portalDeLaCoordinacion(9)).toEqual({ publicado: true, slug: 'instituto-demo' })
    expect((sqlMock.mock.calls[0][0] as TemplateStringsArray).join('?')).toContain('portal_activo = TRUE')
    expect(sqlMock.mock.calls[0].slice(1)).toEqual([9])
  })
  it('sin la llave global (o sin la 074) no se consulta', async () => {
    disponible.mockResolvedValue(false)
    expect(await portalDeLaCoordinacion(9)).toEqual({ publicado: false })
    expect(sqlMock).not.toHaveBeenCalled()
  })
  it('apagado para el instituto, o con un slug que no sirve', async () => {
    sqlMock.mockResolvedValue([])
    expect(await portalDeLaCoordinacion(9)).toEqual({ publicado: false })
    sqlMock.mockResolvedValue([{ slug: null }])
    expect(await portalDeLaCoordinacion(9)).toEqual({ publicado: false })
  })
  it('si la lectura falla, null', async () => {
    sqlMock.mockRejectedValue(new Error('caída'))
    expect(await portalDeLaCoordinacion(9)).toBeNull()
  })
})
