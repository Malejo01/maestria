// @vitest-environment jsdom
/** L63 (ux75) · «Docentes del instituto» con sus cursos abiertos, y «Grupos del instituto» vacío siempre explicado. Datos ficticios. */
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { INSTITUCION } from '@/lib/textos'

const m = vi.hoisted(() => ({ gestion: vi.fn(), cursos: vi.fn(), abiertos: 0 }))
vi.mock('@/lib/db', () => ({ sql: async () => [{ alumnos: null, practicas: null, promedio: null, abiertos: m.abiertos }] }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'coord' }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => true, cursosDeLaDocente: async () => [] }))
vi.mock('@/lib/instituciones-admin-server', () => ({ cursosDeLasDocentes: m.cursos }))
vi.mock('@/lib/instituciones-server', () => ({
  miInstitucion: async () => ({ id: 7, nombre: 'Instituto', rol: 'coordinacion' }),
  vistaDeCoordinacion: async () => ({ institucion: { id: 7, nombre: 'Instituto' }, cursos: [], temasFlojos: [], totales: { alumnos: 0, entregas: 0 } }),
  invitacionesPendientes: async () => [],
  docentesDeLaInstitucion: async () => [
    { userId: 'coord', nombre: 'Dire', rol: 'coordinacion' },
    { userId: 'ana', nombre: 'Ana', rol: 'docente' },
    { userId: 'beto', nombre: 'Beto', rol: 'docente' },
  ],
}))
vi.mock('@/components/institucion/gestion-de-la-institucion', () => ({ GestionDeLaInstitucion: (p: unknown) => (m.gestion(p), null) }))
vi.mock('@/components/institucion/invitar-y-refrescar', () => ({ InvitarYRefrescar: () => null }))

import Page from './page'

const c = INSTITUCION.coordinacion
const conteos = async () => {
  render(await Page())
  return (m.gestion.mock.calls[0][0] as { docentes: { userId: string; cursosAbiertos: number | null }[] }).docentes.map((d) => [d.userId, d.cursosAbiertos])
}

beforeEach(() => {
  vi.stubEnv('MAESTRIA_INSTITUCIONES', '1')
  vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', '1')
  m.abiertos = 0
  m.cursos.mockResolvedValue([{ userId: 'ana', abiertos: 2, conLinkVigente: 1, seSumaron: 9, comparten: 4 }])
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllEnvs()
})

describe('cursos abiertos por docente', () => {
  it('cada docente con su conteo, y 0 si no tiene; la coordinación sin cursos, sin línea', async () => {
    expect(await conteos()).toEqual([['coord', null], ['ana', 2], ['beto', 0]])
    expect(m.cursos).toHaveBeenCalledWith(7)
  })
  it('solo viaja la cantidad de cursos, nada de alumnos', async () => {
    await conteos()
    expect(JSON.stringify(m.gestion.mock.calls[0][0])).not.toMatch(/seSumaron|comparten|conLinkVigente/)
  })
  it.each([null, 'sin_migracion'])('sin el dato (%s), sin línea', async (respuesta) => {
    m.cursos.mockResolvedValue(respuesta)
    expect((await conteos()).every(([, n]) => n === null)).toBe(true)
  })
  it('si la lectura falla, la pantalla se ve igual', async () => {
    m.cursos.mockRejectedValue(new Error('x'))
    expect((await conteos()).every(([, n]) => n === null)).toBe(true)
  })
})

describe('«Grupos del instituto» vacío', () => {
  it('con cursos con link abiertos también explica qué se cuenta', async () => {
    m.abiertos = 1
    const d = render(await Page()).container
    const grupos = d.querySelector('[aria-labelledby="coordinacion-cursos"]')!
    expect(grupos.textContent).toContain(c.cursosVacioEnUnaLinea)
    expect(grupos.textContent).toContain(c.cursosVacioConTotales)
  })
})
