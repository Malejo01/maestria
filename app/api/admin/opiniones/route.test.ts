import { beforeEach, describe, expect, it, vi } from 'vitest'

const { admin, leerOpiniones, consentidos } = vi.hoisted(() => ({
  consentidos: { actual: [] as string[] },
  admin: { actual: { email: 'mauro@x', displayName: 'Mauro' } as { email: string; displayName: string } | null },
  leerOpiniones: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => admin.actual }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/opiniones-server', () => ({ leerOpiniones }))
vi.mock('@/lib/progreso-compartido-server', () => ({ decideNombreConsentido: async () => (id: string) => consentidos.actual.includes(id) }))

import { GET } from './route'

const fila = { materia: 'Álgebra', momento: 'segunda_practica', puntaje: 4, recomendaria: 'si', comentario: 'Más ejemplos', cerrada: false, fecha: '2026-12-01T10:00:00.000Z', alumno: 'Alumna Ficticia', alumnoId: 'u1', materiaId: 1 }
const pedir = (q = '') => GET(new Request(`http://x/api/admin/opiniones${q}`))

beforeEach(() => {
  vi.clearAllMocks()
  admin.actual = { email: 'mauro@x', displayName: 'Mauro' }
  leerOpiniones.mockResolvedValue([fila])
  consentidos.actual = []
})

describe('/api/admin/opiniones (BR4)', () => {
  it('para quien no es admin, 404, también el CSV, y no lee nada', async () => {
    admin.actual = null
    expect((await pedir()).status).toBe(404)
    expect((await pedir('?formato=csv')).status).toBe(404)
    expect(leerOpiniones).not.toHaveBeenCalled()
  })
  it('devuelve el resumen y las opiniones sin el nombre del alumno', async () => {
    const cuerpo = await (await pedir()).json()
    // BR10b: con una sola respuesta, el resumen no lleva promedio (mínimo de 3 por pregunta).
    expect(cuerpo.resumen.porPregunta.sirvio).toBeNull()
    expect(cuerpo.resumen.respuestasPorPregunta.sirvio).toBe(1)
    expect(cuerpo.opiniones).toHaveLength(1)
    expect(JSON.stringify(cuerpo)).not.toContain('Alumna Ficticia')
  })
  it('el CSV es text/csv y no trae el nombre sin consentimiento', async () => {
    const res = await pedir('?formato=csv')
    expect(res.headers.get('Content-Type')).toContain('text/csv')
    const texto = await res.text()
    expect(texto).toContain('Más ejemplos')
    expect(texto).not.toContain('Alumna Ficticia')
  })
  it('con el consentimiento vigente, el nombre aparece en el JSON y en el CSV', async () => {
    consentidos.actual = ['u1']
    expect((await (await pedir()).json()).opiniones[0].alumno).toBe('Alumna Ficticia')
    expect(await (await pedir('?formato=csv')).text()).toContain('Alumna Ficticia')
  })
  it('sin la migración, 409', async () => {
    leerOpiniones.mockResolvedValue('sin_migracion')
    expect((await pedir()).status).toBe(409)
  })
})
