/** EQC6.2 · De quién es la pantalla que manda el pedido: la mía, o la de un invitado que pasó a ser yo. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn(), capturar: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.capturar }))

import { esPantallaDeQuienPide, saberSiEsDeQuienPide } from './duenio-del-pedido-server'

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
    expect(partes.join('?').replace(/\s+/g, ' ')).toContain('u.claimed_by_user_id = ?')
    expect(valores).toEqual(['viejo', 'yo', 'yo'])
  })

  it('dos cambios seguidos (se juntó con otro y ese entró con Google): un segundo salto, solo por un invitado, en la misma consulta', async () => {
    await esPantallaDeQuienPide('a', 'c')
    expect(m.sql).toHaveBeenCalledOnce()
    const texto = (m.sql.mock.calls[0][0] as string[]).join('?').replace(/\s+/g, ' ')
    expect(texto).toContain('LEFT JOIN users medio ON medio.id = u.claimed_by_user_id AND medio.is_guest = TRUE')
    expect(texto).toContain('medio.claimed_by_user_id = ?')
  })

  it('si la consulta falla, se rechaza y queda avisado', async () => {
    m.sql.mockRejectedValue(new Error('caída'))
    expect(await esPantallaDeQuienPide('viejo', 'yo')).toBe(false)
    expect(m.capturar).toHaveBeenCalledOnce()
  })
})

describe('saberSiEsDeQuienPide (EQC6.5)', () => {
  it('distingue «no es» de «no se pudo saber»', async () => {
    expect(await saberSiEsDeQuienPide('otro', 'yo')).toBe(false)
    m.sql.mockRejectedValue(new Error('x'))
    expect(await saberSiEsDeQuienPide('otro', 'yo')).toBeNull()
  })
})
