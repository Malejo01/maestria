import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sql = vi.fn()
vi.mock('@/lib/db', () => ({ sql: (...args: unknown[]) => sql(...args) }))

import { vencimientoDelLinkDeCurso } from '@/lib/aviso-piloto-instituto'
import { crearCurso, renovarLink } from '@/lib/cursos-institucion-server'

/** L62-1 · El link del curso vence en la más tardía de dos fechas: +30 días o el último día del piloto. */
const AHORA = new Date('2027-01-05T12:00:00Z')
const MAS_30 = '2027-02-04T12:00:00.000Z'
const env = (hasta?: string) => ({ MAESTRIA_PILOTO_GRATIS_HASTA: hasta })

beforeEach(() => {
  sql.mockReset().mockImplementation(async (partes: string[]) => {
    const texto = partes.join('?')
    if (texto.includes('SELECT i.slug')) return [{ slug: 'demo' }]
    if (texto.includes('INSERT INTO cursos_institucion')) return [{ id: 7 }]
    return [{ slug: 'demo' }]
  })
})
afterEach(() => void vi.unstubAllEnvs())

describe('L62-1 · vencimientoDelLinkDeCurso', () => {
  it('con el piloto más allá de +30, vence al terminar ese día en Argentina', () => {
    expect(vencimientoDelLinkDeCurso(env('2027-03-15'), AHORA).toISOString()).toBe('2027-03-16T02:59:59.999Z')
  })

  it('con el piloto antes de +30, o ya pasado, +30', () => {
    expect(vencimientoDelLinkDeCurso(env('2027-01-20'), AHORA).toISOString()).toBe(MAS_30)
    expect(vencimientoDelLinkDeCurso(env('2026-12-01'), AHORA).toISOString()).toBe(MAS_30)
  })

  it('sin la variable o ilegible, +30 como hoy', () => {
    for (const valor of [undefined, '', 'marzo', '2027-02-30']) {
      expect(vencimientoDelLinkDeCurso(env(valor), AHORA).toISOString()).toBe(MAS_30)
    }
  })
})

describe('L62-1 · crear y renovar el link', () => {
  it('los dos usan el fin del piloto', async () => {
    vi.stubEnv('MAESTRIA_PILOTO_GRATIS_HASTA', '2027-03-15')
    const creado = await crearCurso('doc', 1, 2, 'A', AHORA)
    expect(creado.ok && creado.venceEl).toBe('2027-03-16T02:59:59.999Z')
    expect((await renovarLink('doc', 7, AHORA))?.venceEl).toBe('2027-03-16T02:59:59.999Z')
  })
})
