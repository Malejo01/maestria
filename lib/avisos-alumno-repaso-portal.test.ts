import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQD2.5 · «Repasar hoy» en la campanita de la invitada con una materia del portal. */
const m = vi.hoisted(() => ({ sql: vi.fn(), portal: true, cuantas: new Map<string, number>(), practico: true, materias: [] as { id: number; nombre: string }[] }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/novedades-server', () => ({ leerNovedades: async () => [] }))
vi.mock('@/lib/avisos/lectura-server', () => ({ leerLectura: async () => ({ vistoEl: null, puedeMarcar: true }), marcarTodoLeido: async () => {} }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (f: unknown) => f }))
vi.mock('@/lib/valvulas-institucion', () => ({ tieneLa077: async () => false }))
vi.mock('@/lib/repaso-server', () => ({
  repasoParaAvisar: vi.fn(async () => ({ cuantas: 9, practicoEnLaSemana: m.practico })),
  repasoPorMateriaParaAvisar: vi.fn(async () => ({ cuantas: m.cuantas, practicoEnLaSemana: m.practico })),
}))
const { captureRouteFailure } = vi.hoisted(() => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDisponible: async () => m.portal, materiasDelViewerEnElPortal: vi.fn(async () => m.materias) }))

import { avisosDelAlumno } from './avisos-alumno-server'
import { repasoPorMateriaParaAvisar } from './repaso-server'

const AHORA = new Date('2026-12-27T15:00:00.000Z')
let institutos: unknown[]
beforeEach(() => {
  vi.clearAllMocks()
  m.portal = true
  m.practico = true
  institutos = [{ id: 4, slug: 'instituto-demo' }]
  m.materias = [{ id: 1, nombre: 'Álgebra' }, { id: 2, nombre: 'Historia' }, { id: 3, nombre: 'Lengua' }, { id: 4, nombre: 'Física' }]
  m.cuantas = new Map([['Álgebra', 2], ['Historia', 1], ['Lengua', 0], ['Física', 7]])
  m.sql.mockImplementation(async (t: string[]) => (t.join('?').includes('instituciones') ? institutos : []))
})
const repaso = async (esInvitado = true) => (await avisosDelAlumno('g1', { esInvitado }, AHORA)).avisos.filter((a) => a.tipo === 'repasoDelDia')

describe('EQD2.5 · repaso de la invitada del portal', () => {
  it('lleva a la portada y cuenta lo que se ve ahí (las tres materias de la portada)', async () => {
    expect(await repaso()).toEqual([expect.objectContaining({ titulo: 'Tenés 3 preguntas para repasar hoy', href: '/i/instituto-demo' })])
  })
  it('un invitado común (sin materias del portal) no recibe nada ni se le cuenta', async () => {
    institutos = []
    expect(await repaso()).toEqual([])
    expect(repasoPorMateriaParaAvisar).not.toHaveBeenCalled()
  })
  it('con el portal apagado, nada', async () => {
    m.portal = false
    expect(await repaso()).toEqual([])
  })
  it('sin práctica en la semana o sin nada para repasar, nada', async () => {
    m.practico = false
    expect(await repaso()).toEqual([])
    m.practico = true
    m.cuantas = new Map()
    expect(await repaso()).toEqual([])
  })
  it('si falla se informa y la campanita sigue; la falta de migración no se informa', async () => {
    vi.mocked(repasoPorMateriaParaAvisar).mockRejectedValueOnce(new Error('caída'))
    expect(await repaso()).toEqual([])
    expect(captureRouteFailure).toHaveBeenCalledWith(expect.any(Error), { endpoint: '/api/avisos', operation: 'repaso-portal' })
    captureRouteFailure.mockClear()
    vi.mocked(repasoPorMateriaParaAvisar).mockRejectedValueOnce(Object.assign(new Error('relation "x" does not exist'), { code: '42P01' }))
    expect(await repaso()).toEqual([])
    expect(captureRouteFailure).not.toHaveBeenCalled()
  })
  it('la cuenta sigue como antes', async () => {
    expect(await repaso(false)).toEqual([expect.objectContaining({ titulo: 'Tenés 9 preguntas para repasar hoy', href: '/aulas' })])
  })
})
