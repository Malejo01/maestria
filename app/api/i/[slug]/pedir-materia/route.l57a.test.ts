/**
 * L57 · C682 — Sin el aviso por mail, el POST no mira ni guarda el email que llegue: ni en la marca del borrador, ni en la
 * tabla de avisos, ni en el mail a los admins.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ crear: vi.fn(), avisar: vi.fn(), guardar: vi.fn(), puedeSalir: vi.fn(), tiene083: vi.fn() }))
vi.mock('@/lib/portal-institucion-server', () => ({ leerPortal: async () => ({ id: 1, slug: 'inst', nombre: 'Instituto Demo', carreras: [] }) }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => ({ id: 'guest_1', isGuest: true }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/pedido-de-materia-server', () => ({
  topeSuperado: () => null,
  contarPedidosDelDia: async () => ({ delInstituto: 0, delInvitado: 0 }),
  leerProgramaDelPedido: async () => ({ ok: true, respuesta: { units: [{ name: 'Unidad 1', topics: [{ name: 'Tema 1' }] }], area: 'lengua', areaConfianza: 1, areaOrigen: 'ia', extractionMethod: 'ai' } }),
  crearBorradorDelPedido: m.crear,
  avisarDelPedido: m.avisar,
  tieneLa083: m.tiene083,
  elAvisoPuedeSalir: m.puedeSalir,
  guardarAvisoDelPedido: m.guardar,
}))

import { POST } from './route'

const EMAIL = 'stg-l57a@example.com'
function llamar(campos: Record<string, string>) {
  const f = new FormData()
  for (const [k, v] of Object.entries({ nombre: 'Lengua', anio: '2', carrera: '', ...campos })) f.append(k, v)
  f.append('file', new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'programa.pdf', { type: 'application/pdf' }))
  return POST(new Request('http://x', { method: 'POST', body: f }), { params: Promise.resolve({ slug: 'inst' }) })
}

beforeEach(() => {
  vi.clearAllMocks()
  m.crear.mockResolvedValue({ id: 7 })
  m.puedeSalir.mockResolvedValue(false)
  m.tiene083.mockResolvedValue(false)
})

describe.each([['sin la 083', false], ['con la 083 y el mail apagado', true]])('C682 · sin aviso (%s)', (_caso, la083) => {
  it.each([
    ['solo email', { email: EMAIL }],
    ['email y casilla', { email: EMAIL, avisame: 'true' }],
  ])('%s: entra el pedido y el email no queda en ningún lado', async (_c, campos) => {
    m.tiene083.mockResolvedValue(la083)
    expect((await llamar(campos)).status).toBe(200)
    expect('email' in m.crear.mock.calls[0][0].marca).toBe(false)
    expect(JSON.stringify([m.crear.mock.calls, m.avisar.mock.calls])).not.toContain(EMAIL)
    expect(m.guardar).not.toHaveBeenCalled()
  })
})

describe('C682 · sin aviso, el email ni se valida', () => {
  it.each([
    ['un email mal escrito', { email: 'xx' }],
    ['la casilla sin email', { avisame: 'true' }],
  ])('%s: no rechaza el pedido', async (_c, campos) => {
    expect((await llamar(campos)).status).toBe(200)
  })
})
