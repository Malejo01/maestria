import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  programaDelPortal: vi.fn(),
  getViewer: vi.fn(),
  materiaDelProgramaDe: vi.fn(),
  crearMateriaDelPrograma: vi.fn(),
  leerAutodidacta: vi.fn(),
  escribirContextoDelAlumno: vi.fn(),
}))
vi.mock('@/lib/portal-institucion-server', () => ({ programaDelPortal: m.programaDelPortal }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.getViewer }))
vi.mock('@/lib/materia-del-programa-server', () => ({ materiaDelProgramaDe: m.materiaDelProgramaDe, crearMateriaDelPrograma: m.crearMateriaDelPrograma }))
vi.mock('@/lib/autodidacta-server', () => ({ leerAutodidacta: m.leerAutodidacta }))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: m.escribirContextoDelAlumno }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { POST } from './route'

const programa = { id: 9, slug: 'matematica-1', nombre: 'Matemática 1' }
const llamar = (cuerpo: unknown, crudo = false) =>
  POST(new Request('http://x/api/i/instituto-demo/materias', { method: 'POST', body: crudo ? (cuerpo as string) : JSON.stringify(cuerpo) }), {
    params: Promise.resolve({ slug: 'instituto-demo' }),
  })

beforeEach(() => {
  Object.values(m).forEach((f) => f.mockReset())
  m.programaDelPortal.mockResolvedValue({ instituto: { id: 1, slug: 'instituto-demo', nombre: 'Instituto Demo' }, programa })
  m.getViewer.mockResolvedValue({ id: 'guest_1', isGuest: true, displayName: 'Ana' })
  m.materiaDelProgramaDe.mockResolvedValue(null)
  m.crearMateriaDelPrograma.mockResolvedValue({ id: 33, creada: true })
  m.leerAutodidacta.mockResolvedValue({ disponible: true })
})

describe('POST /api/i/[slug]/materias', () => {
  it('el invitado recibe su copia del programa, sin fecha y sin compartir', async () => {
    const r = await llamar({ programa: 'matematica-1' })
    expect(await r.json()).toEqual({ id: 33, creada: true })
    expect(m.programaDelPortal).toHaveBeenCalledWith('instituto-demo', 'matematica-1')
    expect(m.crearMateriaDelPrograma).toHaveBeenCalledWith('guest_1', programa, { fechaExamen: null, compartir: false })
    expect(m.leerAutodidacta).not.toHaveBeenCalled()
    expect(m.escribirContextoDelAlumno).not.toHaveBeenCalled()
  })

  it('si ya la tiene, devuelve esa y no crea otra', async () => {
    m.materiaDelProgramaDe.mockResolvedValue(21)
    expect(await (await llamar({ programa: 'matematica-1' })).json()).toEqual({ id: 21, creada: false })
    expect(m.crearMateriaDelPrograma).not.toHaveBeenCalled()
  })

  it('IDOR: un programa de otro instituto, borrador, inexistente o con el portal apagado es el mismo 404', async () => {
    m.programaDelPortal.mockResolvedValue(null)
    for (const cuerpo of [{ programa: 'de-otro-instituto' }, { programa: 5 }, { programa: '' }, {}, { programa: ['a'] }]) {
      const r = await llamar(cuerpo)
      expect(r.status).toBe(404)
      expect((await r.json()).error).toBe('No encontramos esa materia.')
    }
    expect(m.crearMateriaDelPrograma).not.toHaveBeenCalled()
  })

  it('sin nadie: 401', async () => {
    m.getViewer.mockResolvedValue(null)
    expect((await llamar({ programa: 'matematica-1' })).status).toBe(401)
    expect(m.crearMateriaDelPrograma).not.toHaveBeenCalled()
  })

  it('una cuenta sin lugar en «Me preparo solo» recibe 409 (las reglas de siempre)', async () => {
    m.getViewer.mockResolvedValue({ id: 'u1', isGuest: false, displayName: 'Beto' })
    m.leerAutodidacta.mockResolvedValue({ disponible: false })
    expect((await llamar({ programa: 'matematica-1' })).status).toBe(409)
    expect(m.crearMateriaDelPrograma).not.toHaveBeenCalled()
  })

  it('una cuenta con lugar crea la materia y actualiza su barra', async () => {
    m.getViewer.mockResolvedValue({ id: 'u1', isGuest: false, displayName: 'Beto' })
    await llamar({ programa: 'matematica-1' })
    expect(m.escribirContextoDelAlumno).toHaveBeenCalledWith('u1')
  })

  it('un cuerpo que no es JSON: 400', async () => {
    expect((await llamar('nada', true)).status).toBe(400)
  })

  it('una falla de la base es 500 sin detalle', async () => {
    m.crearMateriaDelPrograma.mockRejectedValue(new Error('timeout 10.0.0.1'))
    const r = await llamar({ programa: 'matematica-1' })
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toContain('10.0.0.1')
  })
})
