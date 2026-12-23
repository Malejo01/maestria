import { beforeEach, describe, expect, it, vi } from 'vitest'

/** BJ3 · Al reclamar el progreso del invitado, la barra del alumno se recalcula para la cuenta. Datos ficticios. */
const m = vi.hoisted(() => ({ escribir: vi.fn(), sql: vi.fn(), consultas: vi.fn(() => [] as unknown[]), tx: vi.fn(async (qs: unknown[]) => qs.map(() => [])), nombres: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: Object.assign(m.sql, { transaction: m.tx }) }))
vi.mock('@/auth', () => ({ auth: async () => ({ user: { id: 'cuenta-1', name: 'Ana' } }) }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'token' }) }) }))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'g', verifyGuestToken: async () => 'invitado-1' }))
vi.mock('@/lib/racha-server', () => ({ pasarRachaDeInvitado: async () => undefined }))
// DC1: el traspaso va en una transacción; el armador y las válvulas se controlan acá (su SQL se prueba en destinatario-server.test.ts).
vi.mock('@/lib/destinatario-server', () => ({ traspasarDeInvitadoACuenta: vi.fn(async () => undefined), consultasDelTraspasoDeInvitado: m.consultas, destinatarioDisponible: async () => true }))
vi.mock('@/lib/destinatarios-server', () => ({ tieneLa052: async () => true }))
vi.mock('@/lib/cursos-institucion-server', () => ({ tieneLa076: async () => true }))
vi.mock('@/lib/valvulas-institucion', () => ({ tieneLa079: async () => true }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
// CZ1: la lectura de nombres se controla acá (su SQL se prueba en reclamar-invitado-server.test.ts); `reclamarInvitado` es el de verdad.
vi.mock('@/lib/reclamar-invitado-server', async (original) => ({ ...(await original<typeof import('@/lib/reclamar-invitado-server')>()), nombresParaElTraspaso: m.nombres }))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: m.escribir }))

import { POST } from './route'

beforeEach(() => {
  m.escribir.mockReset()
  m.sql.mockReset()
  m.consultas.mockClear()
  m.tx.mockClear()
  m.nombres.mockReset()
  m.nombres.mockResolvedValue({ invitada: 'Ana', vigente: null, cuenta: 'Ana Pérez' }) // por defecto, el mismo nombre: como hasta CY
})

const pedido = (cuerpo?: unknown) => new Request('http://x', { method: 'POST', body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) })
const seMovioAlgo = () => m.sql.mock.calls.some(([partes]) => /UPDATE|DELETE/.test((partes as string[]).join('?'))) || m.consultas.mock.calls.length > 0 || m.tx.mock.calls.length > 0

describe('POST /api/student/guest/claim · contexto del alumno', () => {
  it('si reclamó, recalcula el contexto de la cuenta', async () => {
    m.sql.mockResolvedValueOnce([{ id: 'invitado-1', claimed_by_user_id: null }]).mockResolvedValue([])
    const res = await POST()
    expect((await res.json()).claimed).toBe(true)
    expect(m.escribir).toHaveBeenCalledWith('cuenta-1')
  })

  it('BV5 · arma el traspaso de las materias con el invitado y la cuenta (DC1: va dentro de la transacción)', async () => {
    m.sql.mockResolvedValueOnce([{ id: 'invitado-1', claimed_by_user_id: null }]).mockResolvedValue([])
    await POST()
    expect(m.consultas).toHaveBeenCalledWith('invitado-1', 'cuenta-1', expect.any(Object))
  })

  it('BV5 · si el traspaso de las materias falla, el invitado no queda reclamado (se puede reintentar)', async () => {
    m.sql.mockResolvedValueOnce([{ id: 'invitado-1', claimed_by_user_id: null }]).mockResolvedValue([])
    m.tx.mockRejectedValueOnce(new Error('la base se cayó'))
    const res = await POST()
    expect(res.status).toBe(500)
    // DC1: la transacción falló entera: el `claimed_by_user_id` iba dentro, así que no quedó puesto, y no hubo camino de respaldo.
    expect(m.tx).toHaveBeenCalledTimes(1)
    expect(m.sql.mock.calls.filter(([partes]) => String((partes as string[]).join('?')).includes('claimed_by_user_id = ')).length).toBe(1)
  })

  it('si ya estaba reclamado, no toca nada', async () => {
    m.sql.mockResolvedValueOnce([{ id: 'invitado-1', claimed_by_user_id: 'otra' }])
    await POST()
    expect(m.escribir).not.toHaveBeenCalled()
  })
})

describe('POST /api/student/guest/claim · compu compartida (CZ1, C203)', () => {
  const otraPersona = { invitada: 'Ana Cz', vigente: null, cuenta: 'Bea Cz' }
  const respondeLaInvitada = () => m.sql.mockResolvedValueOnce([{ id: 'invitado-1', claimed_by_user_id: null }]).mockResolvedValue([])

  it('con nombres distintos y sin confirmado: 409 con el nombre, no mueve nada y no borra la cookie', async () => {
    m.nombres.mockResolvedValue(otraPersona)
    const res = await POST(pedido())
    expect(res.status).toBe(409)
    const cuerpo = await res.json()
    expect(cuerpo).toEqual({ claimed: false, reason: 'preguntar', nombre: 'Ana Cz', par: expect.stringMatching(/^[0-9a-f]{16}$/) })
    expect(JSON.stringify(cuerpo), 'el par no deja ver los ids').not.toMatch(/invitado-1|cuenta-1/)
    expect(m.nombres).toHaveBeenCalledWith('invitado-1', 'cuenta-1')
    expect(seMovioAlgo()).toBe(false)
    expect(m.escribir).not.toHaveBeenCalled()
    expect(res.headers.get('set-cookie')).toBeNull()
  })

  it('con confirmado: true, igual que hoy (se mueve y se borra la cookie)', async () => {
    m.nombres.mockResolvedValue(otraPersona)
    respondeLaInvitada()
    const res = await POST(pedido({ confirmado: true }))
    expect(res.status).toBe(200)
    expect((await res.json()).claimed).toBe(true)
    expect(m.consultas).toHaveBeenCalledWith('invitado-1', 'cuenta-1', expect.any(Object))
    expect(res.headers.get('set-cookie')).toMatch(/g=;/)
  })

  it('«confirmado» que no es true (un texto, un 1) no confirma', async () => {
    m.nombres.mockResolvedValue(otraPersona)
    expect((await POST(pedido({ confirmado: 'true' }))).status).toBe(409)
    expect((await POST(pedido({ confirmado: 1 }))).status).toBe(409)
    expect(seMovioAlgo()).toBe(false)
  })

  it('con nombres iguales, o sin cuerpo, todo como hoy', async () => {
    respondeLaInvitada()
    const res = await POST(pedido())
    expect((await res.json()).claimed).toBe(true)
    expect(m.consultas).toHaveBeenCalledWith('invitado-1', 'cuenta-1', expect.any(Object))
  })

  it('con el salto de BS0b2 alcanza con que coincida uno de los dos nombres', async () => {
    m.nombres.mockResolvedValue({ invitada: 'Bea Cz', vigente: 'Ana Cz', cuenta: 'Ana Cz Ficticia' })
    respondeLaInvitada()
    expect((await POST(pedido())).status).toBe(200)
    m.nombres.mockResolvedValue({ invitada: 'Bea Cz', vigente: 'Carla Cz', cuenta: 'Ana Cz Ficticia' })
    expect((await POST(pedido())).status).toBe(409)
  })

  it('una invitada sin nombre: se pregunta igual, con el texto de «otra persona»', async () => {
    m.nombres.mockResolvedValue({ invitada: null, vigente: null, cuenta: 'Bea Cz' })
    const res = await POST(pedido())
    expect((await res.json()).nombre).toBe('otra persona')
  })

  it('si la lectura de nombres falla: 500 y no se mueve nada', async () => {
    m.nombres.mockRejectedValue(new Error('la base se cayó'))
    expect((await POST(pedido())).status).toBe(500)
    expect(seMovioAlgo()).toBe(false)
  })

  it('sin invitada en la cookie no pregunta ni lee nombres (el nombre que se compara es el de la base, no el de la sesión)', async () => {
    m.nombres.mockResolvedValue(null)
    respondeLaInvitada()
    await POST(pedido())
    expect(m.nombres).toHaveBeenCalledTimes(1)
  })
})
