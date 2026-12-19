import { beforeEach, describe, expect, it, vi } from 'vitest'

/** BV5 · GET /api/autodidacta/[id] y POST .../resultados con un invitado del portal. Base y portal simulados; datos ficticios. */
const m = vi.hoisted(() => ({
  viewer: { actual: null as { id: string; isGuest: boolean } | null },
  quien: vi.fn(),
  leerMateriaPersonal: vi.fn(),
  guardarResultado: vi.fn(async () => true),
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer.actual }))
vi.mock('@/lib/portal-materia-server', () => ({ viewerParaMateriaDe: m.quien }))
vi.mock('@/lib/autodidacta-server', () => ({
  leerMateriaPersonal: m.leerMateriaPersonal,
  guardarResultado: m.guardarResultado,
  archivarMateria: vi.fn(),
  cambiarFechaDeExamen: vi.fn(),
  cambiarNombreDeMateria: vi.fn(),
  nombreDeMateriaValido: vi.fn(),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { GET, PATCH } from './route'
import { POST as RESULTADOS } from './resultados/route'

const INVITADO = { id: 'inv-1', isGuest: true }
const CUENTA = { id: 'cuenta-1', isGuest: false }
const PORTAL = { slug: 'instituto-demo', nombre: 'Instituto Demo' }
const conId = (id: string) => ({ params: Promise.resolve({ id }) })
const resultado = () =>
  new Request('http://localhost/api/autodidacta/7/resultados', { method: 'POST', body: JSON.stringify({ tipo: 'practica', porTema: [{ tema: 'Fracciones', correctas: 2, total: 3 }] }) })

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer.actual = null
  m.quien.mockImplementation(async (v: { id: string; isGuest: boolean } | null) => (v ? { viewer: v, portal: null } : null))
  m.leerMateriaPersonal.mockResolvedValue({ id: 7, nombre: 'Materia de ejemplo' })
})

describe('GET /api/autodidacta/[id]', () => {
  it('una cuenta lee su materia como siempre (sin modo invitado)', async () => {
    m.viewer.actual = CUENTA
    const res = await GET(new Request('http://localhost/x'), conId('7'))
    expect(res.status).toBe(200)
    expect(m.leerMateriaPersonal).toHaveBeenCalledWith('cuenta-1', 7, expect.any(Date), { invitado: false })
  })

  it('un invitado dueño de una materia del portal la lee, en modo invitado', async () => {
    m.viewer.actual = INVITADO
    m.quien.mockResolvedValue({ viewer: INVITADO, portal: PORTAL })
    const res = await GET(new Request('http://localhost/x'), conId('7'))
    expect(res.status).toBe(200)
    expect(m.leerMateriaPersonal).toHaveBeenCalledWith('inv-1', 7, expect.any(Date), { invitado: true })
  })

  it('un invitado con una materia que no es del portal, ajena o con el portal apagado: 401, sin leer nada', async () => {
    m.viewer.actual = INVITADO
    m.quien.mockResolvedValue(null)
    expect((await GET(new Request('http://localhost/x'), conId('7'))).status).toBe(401)
    expect(m.leerMateriaPersonal).not.toHaveBeenCalled()
  })

  it('sin nadie: 401', async () => {
    expect((await GET(new Request('http://localhost/x'), conId('7'))).status).toBe(401)
  })

  it('un id que no sirve es 400 para una cuenta', async () => {
    m.viewer.actual = CUENTA
    expect((await GET(new Request('http://localhost/x'), conId('abc'))).status).toBe(400)
  })
})

describe('PATCH /api/autodidacta/[id] sigue cerrado al invitado', () => {
  it('un invitado del portal no cambia nombre, fecha ni archiva: 401', async () => {
    m.viewer.actual = INVITADO
    m.quien.mockResolvedValue({ viewer: INVITADO, portal: PORTAL })
    const res = await PATCH(new Request('http://localhost/x', { method: 'PATCH', body: JSON.stringify({ archivar: true }) }), conId('7'))
    expect(res.status).toBe(401)
  })
})

describe('POST /api/autodidacta/[id]/resultados', () => {
  it('un invitado dueño de una materia del portal guarda su resultado', async () => {
    m.viewer.actual = INVITADO
    m.quien.mockResolvedValue({ viewer: INVITADO, portal: PORTAL })
    const res = await RESULTADOS(resultado(), conId('7'))
    expect(res.status).toBe(200)
    expect(m.guardarResultado).toHaveBeenCalledWith('inv-1', 7, 'practica', expect.any(Array), null)
  })

  it('un invitado sin materia del portal: 401 y no guarda', async () => {
    m.viewer.actual = INVITADO
    m.quien.mockResolvedValue(null)
    expect((await RESULTADOS(resultado(), conId('7'))).status).toBe(401)
    expect(m.guardarResultado).not.toHaveBeenCalled()
  })

  it('una cuenta guarda como siempre', async () => {
    m.viewer.actual = CUENTA
    expect((await RESULTADOS(resultado(), conId('7'))).status).toBe(200)
  })
})
