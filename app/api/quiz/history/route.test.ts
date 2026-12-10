import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS58 · GET /api/quiz/history con cursor. Sin `antesDe` responde como siempre (más `hayMas`); con él trae los 20 anteriores
 * a ese intento y sólo la lista. Base simulada: lo que se mira es qué se le pide y qué devuelve la ruta.
 */
const { viewer, sqlMock, consultas, filas } = vi.hoisted(() => ({
  viewer: { actual: { id: 'sofia', isGuest: false } as { id: string; isGuest: boolean } | null },
  sqlMock: vi.fn(),
  consultas: [] as { texto: string; valores: unknown[] }[],
  filas: { actual: [] as Record<string, unknown>[] },
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => viewer.actual }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/a-reforzar-alumno-server', () => ({ temasAReforzar: async () => [] }))

import { GET } from './route'

const intento = (n: number) => ({
  id: 1000 - n,
  subject: 'Matemática de Prueba',
  mode: 'practico',
  topics: ['Tema'],
  total_questions: 4,
  correct_answers: 3,
  incorrect_answers: 1,
  score: '7.50',
  passed: true,
  completed_at: new Date(Date.UTC(2026, 10, 30) - n * 3_600_000),
  es_diagnostico: false,
  es_autodidacta: false,
})
const rows = (n: number) => Array.from({ length: n }, (_, i) => intento(i))

beforeEach(() => {
  viewer.actual = { id: 'sofia', isGuest: false }
  consultas.length = 0
  filas.actual = rows(21)
  sqlMock.mockReset()
  sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?')
    consultas.push({ texto, valores })
    if (texto.includes('SELECT id FROM users')) return [{ id: 'sofia' }]
    if (texto.includes('LIMIT 21')) return filas.actual
    return []
  })
})

const pedir = (query = '') => GET(new Request(`http://localhost:3000/api/quiz/history${query}`))
const consultaDeIntentos = () => consultas.find((c) => c.texto.includes('LIMIT 21'))!

describe('GET /api/quiz/history · paginado (LS58)', () => {
  it('sin cursor: los 20 más recientes, `hayMas` y todo lo de siempre', async () => {
    const res = await pedir()
    const cuerpo = await res.json()
    expect(res.status).toBe(200)
    expect(cuerpo.attempts).toHaveLength(20)
    expect(cuerpo.hayMas).toBe(true)
    expect(cuerpo).toHaveProperty('mastery')
    expect(cuerpo).toHaveProperty('totals')
    expect(cuerpo).toHaveProperty('reinforce')
    // Sin cursor la consulta lleva NULL: no filtra nada.
    expect(consultaDeIntentos().valores).toEqual(['sofia', null, null, null])
  })

  it('con 20 o menos, `hayMas` es falso', async () => {
    filas.actual = rows(20)
    expect((await (await pedir()).json()).hayMas).toBe(false)
  })

  it('con cursor: pide los anteriores a ese intento y devuelve sólo la lista y `hayMas`', async () => {
    filas.actual = rows(21)
    const res = await pedir(`?antesDe=${encodeURIComponent('2026-11-20T15:00:00.000Z|55')}`)
    const cuerpo = await res.json()
    expect(Object.keys(cuerpo).sort()).toEqual(['attempts', 'hayMas'])
    expect(cuerpo.attempts).toHaveLength(20)
    expect(cuerpo.hayMas).toBe(true)
    expect(consultaDeIntentos().valores).toEqual(['sofia', '2026-11-20T15:00:00.000Z', '2026-11-20T15:00:00.000Z', 55])
    // Los agregados no se recalculan por página.
    expect(consultas.some((c) => c.texto.includes('GROUP BY att.subject'))).toBe(false)
  })

  it('la última página: menos de 21 filas y `hayMas` falso', async () => {
    filas.actual = rows(7)
    const cuerpo = await (await pedir(`?antesDe=${encodeURIComponent('2026-11-20T15:00:00.000Z|55')}`)).json()
    expect(cuerpo.attempts).toHaveLength(7)
    expect(cuerpo.hayMas).toBe(false)
  })

  it('un cursor mal formado se ignora: responde la primera página completa', async () => {
    for (const malo of ['basura', '2026-11-20T15:00:00.000Z|abc', '|5', 'no-es-fecha|3', '2026-11-20T15:00:00.000Z|0']) {
      const cuerpo = await (await pedir(`?antesDe=${encodeURIComponent(malo)}`)).json()
      expect(cuerpo, malo).toHaveProperty('mastery')
    }
    expect(consultaDeIntentos().valores).toEqual(['sofia', null, null, null])
  })

  it('es del usuario de la sesión: todas las consultas de intentos llevan su id, nunca uno de la URL', async () => {
    await pedir(`?antesDe=${encodeURIComponent('2026-11-20T15:00:00.000Z|55')}&userId=otra`)
    expect(consultaDeIntentos().valores[0]).toBe('sofia')
    expect(consultas.every((c) => !c.valores.includes('otra'))).toBe(true)
  })

  it('sin sesión: 401, sin tocar la base', async () => {
    viewer.actual = null
    const res = await pedir(`?antesDe=${encodeURIComponent('2026-11-20T15:00:00.000Z|55')}`)
    expect(res.status).toBe(401)
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('un invitado tampoco', async () => {
    viewer.actual = { id: 'g1', isGuest: true }
    expect((await pedir()).status).toBe(401)
  })

  it('un intento sin fecha cuenta como la época: ordena al final y el cursor puede nombrarlo', async () => {
    await pedir(`?antesDe=${encodeURIComponent('1970-01-01T00:00:00.000Z|9')}`)
    const { texto, valores } = consultaDeIntentos()
    // Misma expresión en el orden y en la comparación del cursor (milisegundos, época si es NULL), con el id como desempate.
    const expresion = "COALESCE(date_trunc('milliseconds', att.completed_at), 'epoch'::timestamptz)"
    expect(texto).toContain(`ORDER BY ${expresion} DESC, att.id DESC`)
    expect(texto).toContain(`(${expresion}, att.id) < (`)
    expect(valores).toEqual(['sofia', '1970-01-01T00:00:00.000Z', '1970-01-01T00:00:00.000Z', 9])
  })

  it('una página cuyas filas tienen la fecha nula igual se devuelve (no desaparece ni rompe)', async () => {
    filas.actual = [...rows(19), { ...intento(30), completed_at: null }, { ...intento(31), completed_at: null }]
    const cuerpo = await (await pedir()).json()
    expect(cuerpo.attempts).toHaveLength(20)
    expect(cuerpo.hayMas).toBe(true)
  })
})
