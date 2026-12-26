/** EQC6.2 · De quién es la pantalla que manda el pedido: la mía, o la de un invitado que pasó a ser yo. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn(), capturar: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.capturar }))

import { esPantallaDeQuienPide } from './duenio-del-pedido-server'

beforeEach(() => {
  vi.clearAllMocks()
  m.sql.mockResolvedValue([])
})

describe('esPantallaDeQuienPide', () => {
  it.each(['yo', undefined, null, 7])('sin dueño distinto (%s) pasa, sin consultar', async (duenio) => {
    expect(await esPantallaDeQuienPide(duenio, 'yo')).toBe(true)
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('otro id que no quedó unido a quien pide: no', async () => {
    expect(await esPantallaDeQuienPide('otro', 'yo')).toBe(false)
  })

  it('un invitado que quedó unido a quien pide (claimed_by_user_id): sí', async () => {
    m.sql.mockResolvedValue([{ uno: 1 }])
    expect(await esPantallaDeQuienPide('viejo', 'yo')).toBe(true)
    const [partes, ...valores] = m.sql.mock.calls[0] as [TemplateStringsArray, ...unknown[]]
    expect(partes.join('?').replace(/\s+/g, ' ')).toContain('WHERE id = ? AND claimed_by_user_id = ?')
    expect(valores).toEqual(['viejo', 'yo'])
  })

  it('si la consulta falla, se rechaza y queda avisado', async () => {
    m.sql.mockRejectedValue(new Error('caída'))
    expect(await esPantallaDeQuienPide('viejo', 'yo')).toBe(false)
    expect(m.capturar).toHaveBeenCalledOnce()
  })
})
