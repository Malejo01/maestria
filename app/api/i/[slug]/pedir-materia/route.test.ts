import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  leerPortal: vi.fn(),
  getViewer: vi.fn(),
  contar: vi.fn(),
  leer: vi.fn(),
  crear: vi.fn(),
  avisar: vi.fn(),
  tiene083: vi.fn(),
  guardarAviso: vi.fn(),
  puedeSalir: vi.fn(),
}))
vi.mock('@/lib/portal-institucion-server', () => ({ leerPortal: m.leerPortal }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.getViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/pedido-de-materia-server', async () => {
  const real = await vi.importActual<typeof import('@/lib/pedido-de-materia-server')>('@/lib/pedido-de-materia-server').catch(() => null)
  return {
    topeSuperado: (c: { delInstituto: number; delInvitado: number }) => (c.delInvitado >= 3 ? 'invitado' : c.delInstituto >= 10 ? 'instituto' : null),
    contarPedidosDelDia: m.contar,
    leerProgramaDelPedido: m.leer,
    crearBorradorDelPedido: m.crear,
    avisarDelPedido: m.avisar,
    tieneLa083: m.tiene083,
    elAvisoPuedeSalir: m.puedeSalir,
    guardarAvisoDelPedido: m.guardarAviso,
    real,
  }
})

import { POST } from './route'

const PDF = () => new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 1, 2, 3])], 'programa.pdf', { type: 'application/pdf' })
function llamar(campos: Record<string, string | File> = {}, headers: Record<string, string> = {}) {
  const f = new FormData()
  const base: Record<string, string | File> = { nombre: 'Lengua', anio: '2', carrera: 'Profesorado A (ficticio)', email: '', file: PDF(), ...campos }
  for (const [k, v] of Object.entries(base)) f.append(k, v)
  return POST(new Request('http://x/api/i/inst/pedir-materia', { method: 'POST', body: f, headers }), { params: Promise.resolve({ slug: 'inst' }) })
}

beforeEach(() => {
  Object.values(m).forEach((fn) => fn.mockReset())
  m.leerPortal.mockResolvedValue({ id: 1, slug: 'inst', nombre: 'Instituto Demo', carreras: [{ nombre: 'Profesorado A (ficticio)' }, { nombre: 'Profesorado B (ficticio)' }] })
  m.getViewer.mockResolvedValue({ id: 'guest_1', isGuest: true })
  m.contar.mockResolvedValue({ delInstituto: 0, delInvitado: 0 })
  m.leer.mockResolvedValue({ ok: true, respuesta: { units: [{ name: 'Unidad 1', topics: [{ name: 'Tema 1' }] }], area: 'lengua', areaConfianza: 1, areaOrigen: 'ia', extractionMethod: 'ai' } })
  m.crear.mockResolvedValue({ id: 7 })
  m.avisar.mockResolvedValue({ estado: 'enviado', enviados: 1, sinRegistro: 0 })
  m.tiene083.mockResolvedValue(false)
  m.guardarAviso.mockResolvedValue('guardado')
  m.puedeSalir.mockResolvedValue(false)
})

describe('POST /api/i/[slug]/pedir-materia', () => {
  it('portal apagado: 404 y no lee nada', async () => {
    m.leerPortal.mockResolvedValue(null)
    expect((await llamar()).status).toBe(404)
    expect(m.leer).not.toHaveBeenCalled()
  })
  it('sin invitado ni cuenta: 401', async () => {
    m.getViewer.mockResolvedValue(null)
    expect((await llamar()).status).toBe(401)
  })
  it('un Origin de otro sitio: 403', async () => {
    expect((await llamar({}, { origin: 'https://malo.test', host: 'x' })).status).toBe(403)
    expect(m.leer).not.toHaveBeenCalled()
  })
  it('un pedido válido: lee, deja el borrador asignado al instituto con la marca y avisa a los admins', async () => {
    const r = await llamar({ email: 'ana@ejemplo.com' })
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ ok: true })
    expect(m.leer).toHaveBeenCalledTimes(1)
    const borrador = m.crear.mock.calls[0][0]
    expect(borrador.institucionId).toBe(1)
    // Sin la 083 el pedido es el de hoy: el email va en la marca (se borra al publicar, DA1).
    expect(borrador.marca).toMatchObject({ nombre: 'Lengua', anio: 2, carrera: 'Profesorado A (ficticio)', email: 'ana@ejemplo.com', invitadoId: 'guest_1' })
    expect(m.guardarAviso).not.toHaveBeenCalled()
    expect(m.avisar).toHaveBeenCalledWith(expect.objectContaining({ programaId: 7, instituto: 'Instituto Demo' }))
  })
  it('un fallo del mail no tira el pedido', async () => {
    m.avisar.mockResolvedValue({ estado: 'error', enviados: 0, sinRegistro: 0 })
    expect((await llamar()).status).toBe(200)
  })
  it.each([
    ['sin nombre', { nombre: '' }],
    ['sin año', { anio: '' }],
    ['carrera que no es del instituto', { carrera: 'Otra' }],
    ['email inválido', { email: 'xx' }],
    ['sin archivo', { file: '' }],
  ])('%s: 400 y no gasta IA', async (_t, campos) => {
    const r = await llamar(campos as Record<string, string>)
    expect(r.status).toBe(400)
    expect(m.leer).not.toHaveBeenCalled()
  })
  it('un archivo que no es PDF ni Word: 400', async () => {
    const r = await llamar({ file: new File([new Uint8Array([0x89, 0x50])], 'foto.png', { type: 'image/png' }) })
    expect(r.status).toBe(400)
    expect(m.leer).not.toHaveBeenCalled()
  })
  it('más de 4 MB (Vercel corta en 4,5): 413 sin leer', async () => {
    const grande = new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'programa.pdf', { type: 'application/pdf' })
    expect((await llamar({ file: grande })).status).toBe(413)
    expect(m.leer).not.toHaveBeenCalled()
  })
  it('pedidos en paralelo: los que se están leyendo cuentan para el tope', async () => {
    let soltar: () => void = () => {}
    m.leer.mockImplementation(() => new Promise((r) => { soltar = () => r({ ok: false, status: 422 }) }))
    m.contar.mockResolvedValue({ delInstituto: 0, delInvitado: 2 })
    const primero = llamar()
    await vi.waitFor(() => expect(m.leer).toHaveBeenCalledTimes(1))
    expect((await llamar()).status).toBe(429)
    soltar()
    await primero
    expect(m.leer).toHaveBeenCalledTimes(1)
  })
  it('tope por invitado (3) y por instituto (10): 429 antes de leer', async () => {
    m.contar.mockResolvedValue({ delInstituto: 3, delInvitado: 3 })
    expect((await llamar()).status).toBe(429)
    m.contar.mockResolvedValue({ delInstituto: 10, delInvitado: 0 })
    expect((await llamar()).status).toBe(429)
    expect(m.leer).not.toHaveBeenCalled()
    expect(m.crear).not.toHaveBeenCalled()
  })
  it('el pool de invitados agotado (429 del guard): el texto de «ahora no podemos leer»', async () => {
    m.leer.mockResolvedValue({ ok: false, status: 429, error: 'x' })
    const r = await llamar()
    expect(r.status).toBe(429)
    expect((await r.json()).error).toContain('Ahora no podemos leer')
    expect(m.crear).not.toHaveBeenCalled()
  })
  it('L26-a · un PDF pasado de los topes: 422 con el texto de la lectura, no el genérico', async () => {
    m.leer.mockResolvedValue({ ok: false, status: 422, error: 'Tu PDF tiene demasiadas páginas (ficticio).', pdfGrande: true })
    const r = await llamar()
    expect(r.status).toBe(422)
    expect((await r.json()).error).toBe('Tu PDF tiene demasiadas páginas (ficticio).')
    expect(m.crear).not.toHaveBeenCalled()
  })
  it('una lectura que falla: no deja borrador ni manda mail', async () => {
    m.leer.mockResolvedValue({ ok: false, status: 422, error: 'x' })
    expect((await llamar()).status).toBe(422)
    expect(m.crear).not.toHaveBeenCalled()
    expect(m.avisar).not.toHaveBeenCalled()
  })
})

describe('COM8a · el aviso por mail, con consentimiento (C294, C295)', () => {
  beforeEach(() => {
    m.tiene083.mockResolvedValue(true)
    m.puedeSalir.mockResolvedValue(true)
  })
  it('COM8c · si el aviso no puede salir, el pedido se guarda igual pero sin email ni fila, aunque llegue avisame', async () => {
    m.puedeSalir.mockResolvedValue(false)
    const r = await llamar({ email: 'stg-com8-1@example.com', avisame: 'true' })
    expect(r.status).toBe(200)
    expect(m.crear).toHaveBeenCalledTimes(1)
    expect(m.guardarAviso).not.toHaveBeenCalled()
    expect('email' in m.crear.mock.calls[0][0].marca).toBe(false)
    expect(JSON.stringify(m.crear.mock.calls[0][0])).not.toContain('stg-com8-1@example.com')
  })
  it('2 · con email y SIN casilla no guarda el email en ningún lado: ni en la marca ni en la tabla', async () => {
    const r = await llamar({ email: 'stg-com8-1@example.com' })
    expect(r.status).toBe(200)
    expect(m.guardarAviso).not.toHaveBeenCalled()
    const borrador = m.crear.mock.calls[0][0]
    expect('email' in borrador.marca).toBe(false)
    expect(JSON.stringify(borrador)).not.toContain('stg-com8-1@example.com')
    expect(JSON.stringify(m.avisar.mock.calls)).not.toContain('stg-com8-1@example.com')
  })
  it('3 · con email y casilla guarda una fila con el texto que vio, y la marca del borrador no tiene email', async () => {
    const r = await llamar({ email: 'Stg-Com8-1@Example.com', avisame: 'true' })
    expect(r.status).toBe(200)
    expect(m.guardarAviso).toHaveBeenCalledTimes(1)
    expect(m.guardarAviso).toHaveBeenCalledWith({ programaId: 7, userId: 'guest_1', email: 'stg-com8-1@example.com', textoVersion: 'com8-1' })
    const borrador = m.crear.mock.calls[0][0]
    expect('email' in borrador.marca).toBe(false)
    expect(JSON.stringify(borrador)).not.toMatch(/stg-com8-1@example\.com/i)
  })
  it('4 · avisame sin email da el error del email, y no gasta IA ni guarda nada', async () => {
    const r = await llamar({ email: '', avisame: 'true' })
    expect(r.status).toBe(400)
    expect((await r.json()).error).toMatch(/email/i)
    expect(m.leer).not.toHaveBeenCalled()
    expect(m.crear).not.toHaveBeenCalled()
    expect(m.guardarAviso).not.toHaveBeenCalled()
  })
  it('5 · sin la 083 y sin casilla el pedido es el de hoy: el email va en la marca y no se guarda ninguna fila', async () => {
    m.tiene083.mockResolvedValue(false)
    const r = await llamar({ email: 'ana@ejemplo.com' })
    expect(r.status).toBe(200)
    expect(m.guardarAviso).not.toHaveBeenCalled()
    expect(m.crear.mock.calls[0][0].marca.email).toBe('ana@ejemplo.com')
  })
  it('desfase de la 083 · si llega avisame y la 083 no está, el email no se guarda en ningún lado (ni en la marca)', async () => {
    m.tiene083.mockResolvedValue(false)
    m.puedeSalir.mockResolvedValue(false)
    const r = await llamar({ email: 'ana@ejemplo.com', avisame: 'true' })
    expect(r.status).toBe(200)
    expect(m.guardarAviso).not.toHaveBeenCalled()
    expect('email' in m.crear.mock.calls[0][0].marca).toBe(false)
    expect(JSON.stringify(m.crear.mock.calls[0][0])).not.toContain('ana@ejemplo.com')
  })
  it('si la fila no se pudo guardar el pedido sigue en pie', async () => {
    m.guardarAviso.mockRejectedValue(new Error('caída'))
    expect((await llamar({ email: 'ana@ejemplo.com', avisame: 'true' })).status).toBe(200)
  })
})

