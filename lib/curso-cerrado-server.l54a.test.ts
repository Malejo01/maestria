import { beforeEach, describe, expect, it, vi } from 'vitest'

/** C662 · Quién era de un curso que se cerró (092). Sin la migración, todo como antes. */
const m = vi.hoisted(() => ({ sql: vi.fn(), captura: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captura }))

import { cursoCerradoDelLink, materiaDelCursoCerrado, seCerroSuCurso } from './curso-cerrado-server'

const TOKEN = 'a'.repeat(43)
const sinColumna = () => Object.assign(new Error('column "curso_cerrado_id" does not exist'), { code: '42703' })

beforeEach(() => {
  m.sql.mockReset().mockResolvedValue([])
  m.captura.mockReset()
})

describe('L54 · el curso cerrado', () => {
  it('el link de un curso cerrado da su id; uno mal formado ni consulta', async () => {
    m.sql.mockResolvedValue([{ id: 4 }])
    expect(await cursoCerradoDelLink('demo', TOKEN)).toBe(4)
    expect(await cursoCerradoDelLink('demo', 'corto')).toBeNull()
    expect(m.sql).toHaveBeenCalledTimes(1)
    expect(m.sql.mock.calls[0]).not.toContain(TOKEN)
  })

  it('la materia de quien era del curso, o null', async () => {
    m.sql.mockResolvedValueOnce([{ id: 70 }])
    expect(await materiaDelCursoCerrado('alu', 4)).toBe(70)
    expect(await materiaDelCursoCerrado('alu', 4)).toBeNull()
  })

  it('si la materia era de un curso que se cerró', async () => {
    m.sql.mockResolvedValueOnce([{ si: 1 }])
    expect(await seCerroSuCurso('alu', 70)).toBe(true)
    expect(await seCerroSuCurso('alu', 70)).toBe(false)
  })

  it('sin la 092 responde que no, sin avisar error; con otra falla, avisa y responde que no', async () => {
    m.sql.mockRejectedValue(sinColumna())
    expect(await materiaDelCursoCerrado('alu', 4)).toBeNull()
    expect(await seCerroSuCurso('alu', 70)).toBe(false)
    expect(m.captura).not.toHaveBeenCalled()
    m.sql.mockRejectedValue(new Error('base caída'))
    expect(await seCerroSuCurso('alu', 70)).toBe(false)
    expect(m.captura).toHaveBeenCalledTimes(1)
  })
})
