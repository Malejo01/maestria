import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQE6 · La campanita avisa que una tarea cambió de fecha, se reabrió, o que la docente dio otro intento. */
const m = vi.hoisted(() => ({ sql: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/novedades-server', () => ({ leerNovedades: async () => [] }))
vi.mock('@/lib/repaso-server', () => ({ repasoParaAvisar: async () => ({ cuantas: 0, practicoEnLaSemana: false }) }))
vi.mock('@/lib/avisos/lectura-server', () => ({ leerLectura: async () => ({ vistoEl: '2026-12-01T00:00:00.000Z', puedeMarcar: true }), marcarTodoLeido: async () => {} }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (f: unknown) => f }))
vi.mock('@/lib/valvulas-institucion', () => ({ tieneLa077: async () => false }))

import { avisosDelAlumno } from './avisos-alumno-server'

const AHORA = new Date('2026-12-29T12:00:00.000Z')
const tarea = (extra: Record<string, unknown> = {}) => ({
  id: 9, grupo: 'Historia', tarea: 'Parcial', ingreso: '2026-03-01T00:00:00.000Z', tipo: null, diagnostico_id: null, teacher_quiz_id: 3,
  creada: '2026-11-01T00:00:00.000Z', opens_at: null, due_at: '2027-01-09T02:59:00.000Z', max_attempts: 1, intentos: 0, solo_user_id: null, solo_invitacion_id: null,
  cambio: null, cambio_el: null, ...extra,
})
const CAMBIO = { cambio: 'fecha', cambio_el: '2026-12-28T10:00:00.000Z' }

let filas: unknown[]
let dados: unknown[]
beforeEach(() => {
  filas = []
  dados = []
  m.sql.mockReset().mockImplementation(async (t: string[]) => {
    const q = t.join('?')
    if (q.includes('to_regclass')) return [{ esta: true }]
    if (q.includes('FROM intentos_de_mas')) return dados
    return q.includes('AS diagnostico_id') ? filas : []
  })
})
const pedir = async () => (await avisosDelAlumno('u1', { esInvitado: false }, AHORA)).avisos.filter((a) => ['tareaCambio', 'otroIntento'].includes(a.tipo))

describe('EQE6.2 · cambió la fecha', () => {
  it('dice cuándo cierra ahora, y la clave cambia con cada cambio', async () => {
    filas = [tarea(CAMBIO)]
    expect(await pedir()).toEqual([
      expect.objectContaining({ tipo: 'tareaCambio', clave: 'tareaCambio|9|2026-12-28T10:00:00.000Z', titulo: expect.stringMatching(/^Cambió la fecha: ahora cierra el .*0?8\/0?1/), detalle: 'Historia · Parcial', href: '/aulas?tarea=9', noLeido: true }),
    ])
  })

  it('reabierta sin cierre lo dice así', async () => {
    filas = [tarea({ ...CAMBIO, cambio: 'reabierta', due_at: null })]
    expect((await pedir())[0].titulo).toBe('Se volvió a abrir')
  })

  it.each([
    ['ya la entregó y no tiene más intentos', { ...CAMBIO, intentos: 1 }],
    ['está cerrada', { ...CAMBIO, due_at: '2026-12-28T12:00:00.000Z' }],
    ['entró al grupo después del cambio', { ...CAMBIO, ingreso: '2026-12-28T15:00:00.000Z' }],
    ['fue hace más de 14 días', { ...CAMBIO, cambio_el: '2026-12-01T10:00:00.000Z' }],
    ['no cambió (o falta la 090)', {}],
    ['es de otro alumno', { ...CAMBIO, solo_user_id: 'otro' }],
  ])('no avisa si %s', async (_que, extra) => {
    filas = [tarea(extra)]
    expect(await pedir()).toEqual([])
  })

  it('las partes de un diagnóstico dan un solo aviso', async () => {
    const parte = { ...CAMBIO, tipo: 'diagnostico', diagnostico_id: '5' }
    filas = [tarea(parte), tarea({ ...parte, id: 10, cambio_el: '2026-12-28T10:00:05.000Z' })]
    const avisos = await pedir()
    expect(avisos.map((a) => a.clave)).toEqual(['tareaCambio|d5|2026-12-28T10:00:05.000Z'])
  })
})

describe('EQE6.1 · le dieron otro intento', () => {
  const dado = { assignment_id: 9, cuantos: 1, hasta: '2026-12-31T02:59:00.000Z', creado_el: '2026-12-29T10:00:00.000Z' }

  it('lo avisa con su fecha; ya usado, no', async () => {
    dados = [dado]
    filas = [tarea({ intentos: 1, due_at: '2026-12-20T00:00:00.000Z' })]
    expect(await pedir()).toEqual([expect.objectContaining({ tipo: 'otroIntento', titulo: expect.stringMatching(/^Tu docente te dio otra oportunidad, hasta el 30\/12/), href: '/aulas?tarea=9' })])
    filas = [tarea({ intentos: 2, due_at: '2026-12-20T00:00:00.000Z' })]
    expect(await pedir()).toEqual([])
  })
})
