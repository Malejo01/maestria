import { beforeEach, describe, expect, it, vi } from 'vitest'

interface Consulta {
  texto: string
  valores: unknown[]
}

const m = vi.hoisted(() => ({ transaccion: [] as { texto: string; valores: unknown[] }[], getViewer: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.getViewer }))
vi.mock('@/lib/db', () => {
  const sql = Object.assign((partes: TemplateStringsArray, ...valores: unknown[]) => ({ texto: partes.join('?').replace(/\s+/g, ' ').trim(), valores }), {
    transaction: vi.fn(async (consultas: Consulta[]) => {
      m.transaccion.push(...consultas)
      return [[], [{ id: 'u1', email: 'a@x.com', name: consultas[1].valores[0], role: 'ALUMNO', is_onboarded: true }]]
    }),
  })
  return { sql }
})
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/modalidad-server', () => ({ guardarModalidad: vi.fn() }))
vi.mock('@/lib/mails-bienvenida-server', () => ({ enviarBienvenida1: vi.fn(), rolYAltaDe: vi.fn() }))
vi.mock('@/lib/meta-capi-hitos', () => ({ enviarEventoDeHito: vi.fn() }))

import { PATCH } from './route'

const guardar = (name: unknown) => PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify({ name }) }))

beforeEach(() => {
  m.transaccion = []
  m.getViewer.mockResolvedValue({ id: 'u1', isGuest: false, role: 'ALUMNO', email: 'a@x.com', displayName: 'Ana' })
})

describe('PATCH /api/user/profile · EQE2.2, el nombre', () => {
  it('guarda el nombre limpio y, en la misma transacción, las copias que eran iguales al viejo (antes de pisarlo)', async () => {
    const res = await guardar('  Ana   María  ')
    expect(res.status).toBe(200)
    expect((await res.json()).profile.displayName).toBe('Ana María')
    const [copias, cuenta] = m.transaccion
    expect(copias.texto).toContain('UPDATE classroom_members SET display_name')
    expect(copias.texto).toContain('TRIM(display_name) = (SELECT TRIM(name) FROM users')
    expect(cuenta.texto).toContain('UPDATE users SET name')
    expect(cuenta.valores).toEqual(['Ana María', 'u1'])
  })

  it.each([['A'], [''], ['x'.repeat(81)], ['Ana\u0007'], [null]])('con %j: 400 con el motivo y no toca la base', async (name) => {
    const res = await guardar(name)
    expect(res.status).toBe(400)
    expect(typeof (await res.json()).error).toBe('string')
    expect(m.transaccion).toEqual([])
  })

  it('un invitado no tiene cuenta: 401', async () => {
    m.getViewer.mockResolvedValue({ id: 'guest_1', isGuest: true, role: 'ALUMNO', email: null, displayName: 'Invi' })
    expect((await guardar('Otra')).status).toBe(401)
    expect(m.transaccion).toEqual([])
  })
})
