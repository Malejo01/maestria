import { beforeEach, describe, expect, it, vi } from 'vitest'

interface Consulta {
  texto: string
  valores: unknown[]
}

const m = vi.hoisted(() => ({
  viewer: null as unknown,
  persona: { id: 'u1', email: 'ana@x.com', role: 'ALUMNO' } as Record<string, unknown> | null,
  pagos: { total: 0, pendientes: 0 },
  pagosSeConservan: false,
  unicaCoordinacion: false,
  reclamados: [] as string[],
  transaccion: [] as Consulta[],
  fallaLaTransaccion: null as unknown,
  alFallar: () => {},
  borradas: [] as string[],
}))

vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn(async () => m.viewer) }))
vi.mock('next/headers', () => ({ cookies: async () => ({ delete: (n: string) => m.borradas.push(n) }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => {
  function responder(texto: string): unknown[] {
    if (texto.includes('to_regclass'))
      return [{ pagos: true, pagos_se_conservan: m.pagosSeConservan, instituciones: true, cursos: true, pases_del_instituto: true, reparto: true, reportes: true, resuelto_por: true, ensayos: true }]
    if (texto.startsWith('SELECT id, email, role FROM users')) return m.persona ? [m.persona] : []
    if (texto.includes('FILTER (WHERE estado')) return [m.pagos]
    if (texto.startsWith('SELECT 1 FROM miembros_institucion')) return m.unicaCoordinacion ? [{ uno: 1 }] : []
    if (texto.startsWith('WITH RECURSIVE')) return m.reclamados.map((id) => ({ id }))
    return []
  }
  const sql = Object.assign(
    (partes: TemplateStringsArray, ...valores: unknown[]) => {
      const texto = partes.join('?').replace(/\s+/g, ' ').trim()
      return { texto, valores, then: (ok: (v: unknown) => unknown, mal: (e: unknown) => unknown) => Promise.resolve(responder(texto)).then(ok, mal) }
    },
    {
      transaction: vi.fn(async (consultas: Consulta[]) => {
        if (m.fallaLaTransaccion) {
          m.alFallar()
          throw m.fallaLaTransaccion
        }
        m.transaccion.push(...consultas.map(({ texto, valores }) => ({ texto, valores })))
        return []
      }),
    },
  )
  return { sql }
})

import { DELETE, GET } from './route'

const pedir = (cuerpo: unknown = { confirmacion: 'BORRAR' }, cabeceras: Record<string, string> = {}) =>
  DELETE(new Request('http://app.test/api/cuenta/baja', { method: 'DELETE', headers: cabeceras, body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) }))

beforeEach(() => {
  delete process.env.ADMIN_EMAILS
  m.viewer = { id: 'u1', isGuest: false, role: 'ALUMNO', email: 'ana@x.com', displayName: 'Ana' }
  m.persona = { id: 'u1', email: 'ana@x.com', role: 'ALUMNO' }
  m.pagos = { total: 0, pendientes: 0 }
  m.pagosSeConservan = false
  m.unicaCoordinacion = false
  m.reclamados = []
  m.transaccion = []
  m.fallaLaTransaccion = null
  m.alFallar = () => {}
  m.borradas = []
})

describe('DELETE /api/cuenta/baja', () => {
  it.each([[null], [{ id: 'guest_1', isGuest: true, email: null }]])('sin sesión real (%j): 401 y no borra', async (viewer) => {
    m.viewer = viewer
    expect((await pedir()).status).toBe(401)
    expect(m.transaccion).toEqual([])
  })

  it('una cuenta que ya no está: 401', async () => {
    m.persona = null
    expect((await pedir()).status).toBe(401)
    expect(m.transaccion).toEqual([])
  })

  it('un pedido de otro sitio: 403 y no borra', async () => {
    expect((await pedir(undefined, { origin: 'http://otro.test', host: 'app.test' })).status).toBe(403)
    expect(m.transaccion).toEqual([])
  })

  it.each([[{}], [{ confirmacion: 'borrar' }], [{ confirmacion: 'SI' }]])('sin la palabra (%j): 400 y no borra', async (cuerpo) => {
    expect((await pedir(cuerpo)).status).toBe(400)
    expect(m.transaccion).toEqual([])
  })

  it('un cuerpo roto: 400', async () => {
    expect((await pedir('{')).status).toBe(400)
  })

  it('una cuenta de administración no se borra', async () => {
    process.env.ADMIN_EMAILS = 'ana@x.com'
    const res = await pedir()
    expect(res.status).toBe(403)
    expect(await res.json()).toMatchObject({ codigo: 'admin' })
    expect(m.transaccion).toEqual([])
  })

  it('con un pago pendiente: 409 `pago_pendiente`, también si los pagos se conservan', async () => {
    m.pagos = { total: 1, pendientes: 1 }
    m.pagosSeConservan = true
    const res = await pedir()
    expect(res.status).toBe(409)
    const cuerpo = await res.json()
    expect(cuerpo.codigo).toBe('pago_pendiente')
    expect(cuerpo.error).toMatch(/pago pendiente.*@/i)
    expect(m.transaccion).toEqual([])
  })

  it('con pagos y sin dónde conservarlos: 409 `tiene_pagos`', async () => {
    m.pagos = { total: 2, pendientes: 0 }
    const res = await pedir()
    expect(res.status).toBe(409)
    expect((await res.json()).codigo).toBe('tiene_pagos')
    expect(m.transaccion).toEqual([])
  })

  it('con `pagos.user_id` que admite NULL, el pago queda sin la persona', async () => {
    m.pagos = { total: 2, pendientes: 0 }
    m.pagosSeConservan = true
    expect((await pedir()).status).toBe(200)
    const textos = m.transaccion.map((c) => c.texto)
    const suelta = textos.findIndex((t) => t.startsWith('UPDATE pagos SET user_id = NULL'))
    expect(suelta).toBeGreaterThan(-1)
    expect(suelta).toBeLessThan(textos.indexOf('DELETE FROM users WHERE id = ?'))
  })

  it('única coordinación de un instituto: 409 `unica_coordinacion`', async () => {
    m.unicaCoordinacion = true
    const res = await pedir()
    expect(res.status).toBe(409)
    expect((await res.json()).codigo).toBe('unica_coordinacion')
  })

  it('borra en una transacción: primero toma la fila, revisa los frenos y borra la propia cuenta al final', async () => {
    m.reclamados = ['guest_a', 'guest_b']
    const res = await pedir()
    expect(res.status).toBe(200)
    const textos = m.transaccion.map((c) => c.texto)
    expect(textos[0]).toBe('SELECT id FROM users WHERE id = ? FOR UPDATE')
    expect(textos[1]).toContain('FROM pagos')
    expect(textos.at(-1)).toBe('DELETE FROM users WHERE id = ?')
    expect(m.transaccion.at(-1)!.valores).toEqual(['u1'])
    // Los invitados que reclamó se van antes, con su contenido; y nada queda con su email en los códigos de ingreso.
    expect(m.transaccion.at(-2)!.valores).toEqual([['guest_a', 'guest_b']])
    expect(textos.some((t) => t.startsWith('DELETE FROM verification_tokens'))).toBe(true)
    expect(textos.some((t) => t.startsWith('UPDATE reparto_practicas'))).toBe(true)
    expect(m.borradas).toContain('maestria_guest')
  })

  it('si un freno aparece entre la lectura y el borrado, no se borra y se dice cuál', async () => {
    m.fallaLaTransaccion = Object.assign(new Error('division by zero'), { code: '22012' })
    m.alFallar = () => (m.pagos = { total: 1, pendientes: 1 })
    const res = await pedir()
    expect(res.status).toBe(409)
    expect((await res.json()).codigo).toBe('pago_pendiente')
  })

  it('si la transacción falla por otra cosa: 500, sin éxito', async () => {
    m.fallaLaTransaccion = new Error('se cortó')
    expect((await pedir()).status).toBe(500)
    expect(m.borradas).toEqual([])
  })
})

describe('GET /api/cuenta/baja', () => {
  it('sin sesión: 401', async () => {
    m.viewer = null
    expect((await GET()).status).toBe(401)
  })

  it('devuelve lo que se pierde y los frenos', async () => {
    m.pagos = { total: 1, pendientes: 0 }
    const cuerpo = await (await GET()).json()
    expect(cuerpo.bloqueos).toEqual(['tiene_pagos'])
    expect(cuerpo.perdida.alumno).toEqual({ tareasEntregadas: 0, intentos: 0, materiasPersonales: 0, grupos: 0 })
    expect(cuerpo.perdida.planVigente).toBeNull()
  })
})
