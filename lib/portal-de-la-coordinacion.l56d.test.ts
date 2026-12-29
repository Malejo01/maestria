import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L56 (C678) · Qué hay en el portal y qué le pidieron: una sola consulta, con su válvula. */
const { sqlMock, fallo } = vi.hoisted(() => ({ sqlMock: vi.fn(), fallo: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDisponible: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: fallo }))

import { materiasDelPortal } from './portal-de-la-coordinacion-server'

const consulta = () => (sqlMock.mock.calls[0][0] as TemplateStringsArray).join('?')

beforeEach(() => {
  vi.clearAllMocks()
  sqlMock.mockResolvedValue([{ publicadas: 4, pedidas: 2 }])
})

describe('materiasDelPortal', () => {
  it('cuenta en una sola consulta las publicadas y las pedidas sin publicar, solo de ese instituto', async () => {
    expect(await materiasDelPortal(9)).toEqual({ publicadas: 4, pedidas: 2 })
    expect(sqlMock).toHaveBeenCalledTimes(1)
    expect(consulta()).toContain("estado = 'publicado' AND slug IS NOT NULL")
    expect(consulta()).toContain("estado = 'borrador' AND jsonb_typeof(perfil -> 'pedidoDeAlumno') = 'object'")
    expect(consulta()).toContain('institucion_id = ?')
    expect(sqlMock.mock.calls[0].slice(1)).toEqual([9])
  })
  it('sin la tabla o la columna, null y sin avisar', async () => {
    sqlMock.mockRejectedValue(Object.assign(new Error('relation does not exist'), { code: '42P01' }))
    expect(await materiasDelPortal(9)).toBeNull()
    expect(fallo).not.toHaveBeenCalled()
  })
  it('con otra falla, null y se avisa', async () => {
    sqlMock.mockRejectedValue(new Error('caída'))
    expect(await materiasDelPortal(9)).toBeNull()
    expect(fallo).toHaveBeenCalledOnce()
  })
})
