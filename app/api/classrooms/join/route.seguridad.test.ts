import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS272 · /api/classrooms/join lo puede llamar cualquiera, sin sesión:
 *  - un cuerpo ilegible es un pedido mal hecho (400), no una falla del servidor;
 *  - un error de la base no le muestra al desconocido el texto interno (`details`);
 *  - un código inventado (con la forma válida) da el mismo 404 que uno que no existe, sin dato alguno.
 */
const m = vi.hoisted(() => ({ fallar: false }))

vi.mock('@/lib/db', () => ({
  sql: async () => {
    if (m.fallar) throw new Error('relation "classrooms" does not exist (host ep-secreto.neon.tech)')
    return []
  },
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn().mockResolvedValue(null) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn(), captureGuestJoinCapReached: vi.fn() }))

import { POST } from './route'

const pedir = (cuerpo: string) =>
  POST(new Request('http://x/api/classrooms/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: cuerpo }))

beforeEach(() => {
  m.fallar = false
})

describe('POST /api/classrooms/join · lo que ve un desconocido', () => {
  it('un cuerpo que no es JSON da 400, no 500', async () => {
    const res = await pedir('{no es json')
    expect(res.status).toBe(400)
  })

  it('un cuerpo `null` o sin código da 400', async () => {
    expect((await pedir('null')).status).toBe(400)
    expect((await pedir('{}')).status).toBe(400)
  })

  it('un código con la forma válida pero inexistente da 404 sin más datos', async () => {
    const res = await pedir(JSON.stringify({ code: 'ABC234', displayName: 'Ana' }))
    expect(res.status).toBe(404)
    expect(Object.keys(await res.json())).toEqual(['error'])
  })

  it('una falla de la base no filtra su mensaje interno', async () => {
    m.fallar = true
    const res = await pedir(JSON.stringify({ code: 'ABC234', displayName: 'Ana' }))
    expect(res.status).toBe(500)
    const texto = JSON.stringify(await res.json())
    expect(texto).not.toContain('ep-secreto')
    expect(texto).not.toContain('relation')
  })
})
