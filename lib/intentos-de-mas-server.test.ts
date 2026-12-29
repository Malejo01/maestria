import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: (t: TemplateStringsArray, ...v: unknown[]) => m.sql(t.join('?'), v) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: vi.fn(async (f: unknown[]) => f) }))

import { conIntentosDeMas, conIntentosDeMasSiHaceFalta, conLoDeMas, darOtroIntento, otroIntentoDeLaTarea, plazosPropiosVigentes, quitarPlazos } from './intentos-de-mas-server'

const AHORA = new Date('2026-12-29T12:00:00Z')
const TAREA = { id: 9, opens_at: null, due_at: null, max_attempts: 1, classroom_status: 'open', tipo: null, solo_user_id: null, solo_invitacion_id: null }
const VENCIDA = { ...TAREA, due_at: new Date('2026-12-28T12:00:00Z') }

/** `con089`, la tarea, lo ya dado y los intentos usados (null: no está en el curso). */
function base({ con089 = true, tarea = TAREA as object | null, dados = [] as object[], usados = 1 as number | null } = {}) {
  m.sql.mockImplementation(async (texto: string) => {
    if (texto.includes("to_regclass('intentos_de_mas')")) return [{ esta: con089 }]
    if (texto.includes('INSERT INTO')) return []
    if (texto.includes('FROM intentos_de_mas')) return dados
    if (texto.includes('FROM classroom_members')) return usados === null ? [] : [{ usados }]
    return tarea ? [tarea] : []
  })
}
const guardado = () => m.sql.mock.calls.find(([t]) => String(t).includes('INSERT INTO'))

beforeEach(() => void m.sql.mockReset())

describe('EQE6.1 · la ventana con lo que se le dio', () => {
  it('suma intentos y toma el cierre más tardío', () => {
    const f = conLoDeMas({ max_attempts: 1, due_at: '2026-12-28T00:00:00Z' }, { cuantos: 2, hasta: '2026-12-30T00:00:00Z' })
    expect(f.max_attempts).toBe(3)
    expect(new Date(f.due_at as never).toISOString()).toBe('2026-12-30T00:00:00.000Z')
    // La docente corrió la tarea para todos más allá de lo suyo: vale la de todos.
    expect(conLoDeMas({ max_attempts: 1, due_at: '2027-01-05T00:00:00Z' }, { cuantos: 1, hasta: '2026-12-30T00:00:00Z' }).due_at).toBe('2027-01-05T00:00:00Z')
  })

  it('sin tope sigue sin tope, y sin fecha sigue sin fecha', () => {
    expect(conLoDeMas({ max_attempts: null, due_at: null }, { cuantos: 1, hasta: '2026-12-30T00:00:00Z' })).toEqual({ max_attempts: null, due_at: null })
  })

  it('sin la 089 las filas quedan como vienen y no se lee la tabla', async () => {
    base({ con089: false })
    const filas = [{ id: 9, max_attempts: 1, due_at: null }]
    expect(await conIntentosDeMas(filas, 'u1')).toBe(filas)
    expect(m.sql).toHaveBeenCalledTimes(1)
  })
})

describe('EQE6.1 · al abrir la tarea', () => {
  const abierta = { id: 9, max_attempts: 1, due_at: null, opens_at: null, classroom_status: 'open' }
  it('si ya la puede hacer, no consulta nada', async () => {
    base()
    expect(await conIntentosDeMasSiHaceFalta(abierta, 'u1', 0)).toBe(abierta)
    expect(m.sql).not.toHaveBeenCalled()
  })
  it('si no le quedan intentos, suma los que le dieron', async () => {
    base({ dados: [{ assignment_id: 9, cuantos: 1, hasta: null }] })
    expect((await conIntentosDeMasSiHaceFalta(abierta, 'u1', 1)).max_attempts).toBe(2)
  })
})

describe('EQE6.1 · darle otro intento a un alumno', () => {
  it('sin intentos: se guarda, sin pedir fecha', async () => {
    base()
    expect(await darOtroIntento(4, 9, 'u1', null, AHORA)).toBe('ok')
    expect(guardado()![1]).toContain('u1')
  })

  it('vencida: pide la fecha, y con ella se guarda', async () => {
    base({ tarea: VENCIDA, usados: 0 })
    expect(await darOtroIntento(4, 9, 'u1', null, AHORA)).toBe('falta-hasta')
    expect(guardado()).toBeUndefined()
    expect(await darOtroIntento(4, 9, 'u1', new Date('2026-12-31T00:00:00Z'), AHORA)).toBe('ok')
    expect(guardado()![1]).toContain('2026-12-31T00:00:00.000Z')
  })

  it.each([
    ['ya puede rendir', { usados: 0 }, 'no-hace-falta'],
    ['ya se le dio uno y no lo usó', { dados: [{ assignment_id: 9, cuantos: 1, hasta: null }] }, 'no-hace-falta'],
    ['no está en el curso', { usados: null }, 'no-encontrada'],
    ['la tarea es de otro alumno', { tarea: { ...TAREA, solo_user_id: 'otro' } }, 'no-encontrada'],
    ['la tarea no existe', { tarea: null }, 'no-encontrada'],
    ['es un diagnóstico', { tarea: { ...TAREA, tipo: 'diagnostico' } }, 'no-corresponde'],
    ['el curso está cerrado', { tarea: { ...TAREA, classroom_status: 'closed' } }, 'no-corresponde'],
    ['falta la 089', { con089: false }, 'sin-migracion'],
  ])('%s: no guarda nada', async (_que, datos, esperado) => {
    base(datos as never)
    expect(await darOtroIntento(4, 9, 'u1', null, AHORA)).toBe(esperado)
    expect(guardado()).toBeUndefined()
  })
})

describe('EQE6.1 · a quién se le ofrece', () => {
  it('a quien no le queda nada por hacer; no a quien todavía puede', async () => {
    base({ dados: [{ user_id: 'u2', cuantos: 1, hasta: null }] })
    const o = (await otroIntentoDeLaTarea(4, 9, AHORA))!
    expect(o.vencida).toBe(false)
    expect([o.puedeRendir('u1', 0), o.puedeRendir('u1', 1), o.puedeRendir('u2', 1), o.puedeRendir('u2', 2)]).toEqual([true, false, true, false])
  })

  it('cerrada: dice hasta cuándo tiene quien tiene su propio plazo, y nada de uno que ya pasó', async () => {
    base({ tarea: VENCIDA, dados: [{ user_id: 'u2', cuantos: 0, hasta: '2027-01-05T00:00:00Z' }, { user_id: 'u3', cuantos: 0, hasta: '2020-01-01T00:00:00Z' }] })
    const o = (await otroIntentoDeLaTarea(4, 9, AHORA))!
    expect([o.plazoPropio('u1'), o.plazoPropio('u2'), o.plazoPropio('u3')]).toEqual([null, '2027-01-05T00:00:00.000Z', null])
  })

  it('sin la 089 no se ofrece', async () => {
    base({ con089: false })
    expect(await otroIntentoDeLaTarea(4, 9, AHORA)).toBeNull()
  })
})

describe('EQE6.1 · los plazos propios', () => {
  it('sin la 089, o sin tareas, no se lee ni se escribe la tabla', async () => {
    base({ con089: false })
    expect(await plazosPropiosVigentes({ tareas: [9] })).toEqual([])
    await quitarPlazos(9)
    expect(m.sql.mock.calls.every(([t]) => String(t).includes('to_regclass'))).toBe(true)
    expect(await plazosPropiosVigentes({ tareas: [] })).toEqual([])
  })

  it('quitarlos es de una persona o de toda la tarea', async () => {
    base()
    await quitarPlazos(9, 'u1')
    await quitarPlazos(9)
    const escrituras = m.sql.mock.calls.filter(([t]) => String(t).includes('SET hasta = NULL'))
    expect(escrituras.map(([, valores]) => valores)).toEqual([[9, 'u1', 'u1'], [9, null, null]])
  })
})
