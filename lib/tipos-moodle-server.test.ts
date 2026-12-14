/**
 * LS420 · `laBaseAceptaElTipo` preguntaba a `pg_constraint` en cada llamada: `save-result` la llama una vez por cada tipo
 * Moodle distinto de la tarea (y en cada guardado). Ahora una sola lectura sirve a todos los tipos, un «sí» se recuerda para
 * siempre (una migración no vuelve a cerrar el CHECK) y un «no» unos segundos (por si se aplica la 042).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, captureRouteFailure } = vi.hoisted(() => ({ sqlMock: vi.fn(), captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))

import { laBaseAceptaElTipo, olvidarLaBaseAceptaElTipo } from './tipos-moodle-server'

const VIEJO = [{ def: "CHECK ((question_type = ANY (ARRAY['multiple_choice'::text, 'short_answer'::text])))" }]
const NUEVO = [{ def: "CHECK ((question_type = ANY (ARRAY['multiple_choice'::text, 'short_answer'::text, 'matching'::text, 'gaps'::text, 'ordering'::text])))" }]

beforeEach(() => {
  sqlMock.mockReset()
  captureRouteFailure.mockReset()
  olvidarLaBaseAceptaElTipo()
})

describe('laBaseAceptaElTipo · cantidad de consultas', () => {
  it('tres tipos Moodle en un mismo guardado: una sola consulta (antes eran tres)', async () => {
    sqlMock.mockResolvedValue(NUEVO)
    const r = await Promise.all([laBaseAceptaElTipo('matching'), laBaseAceptaElTipo('gaps'), laBaseAceptaElTipo('ordering')])
    expect(r).toEqual([true, true, true])
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })

  it('en secuencia, como lo hace save-result: una consulta para los tres', async () => {
    sqlMock.mockResolvedValue(NUEVO)
    for (const t of ['matching', 'gaps', 'ordering']) expect(await laBaseAceptaElTipo(t)).toBe(true)
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })

  it('un sí se recuerda: los guardados siguientes no consultan', async () => {
    sqlMock.mockResolvedValue(NUEVO)
    await laBaseAceptaElTipo('matching')
    sqlMock.mockClear()
    for (let i = 0; i < 5; i++) expect(await laBaseAceptaElTipo('matching')).toBe(true)
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('un no se recuerda unos segundos y después vuelve a preguntar (por si se aplicó la 042)', async () => {
    sqlMock.mockResolvedValue(VIEJO)
    expect(await laBaseAceptaElTipo('matching', 1_000)).toBe(false)
    expect(await laBaseAceptaElTipo('matching', 5_000)).toBe(false)
    expect(sqlMock).toHaveBeenCalledTimes(1)
    sqlMock.mockResolvedValue(NUEVO)
    expect(await laBaseAceptaElTipo('matching', 20_000)).toBe(true)
    expect(sqlMock).toHaveBeenCalledTimes(2)
  })

  it('un tipo que la base no acepta no contagia a los que sí', async () => {
    sqlMock.mockResolvedValue([{ def: "CHECK ((question_type = ANY (ARRAY['multiple_choice'::text, 'matching'::text])))" }])
    expect(await laBaseAceptaElTipo('matching')).toBe(true)
    expect(await laBaseAceptaElTipo('gaps')).toBe(false)
  })
})

describe('laBaseAceptaElTipo · lo que no cambia', () => {
  it('sin CHECK sobre question_type acepta todo, como antes (every sobre vacío)', async () => {
    sqlMock.mockResolvedValue([])
    expect(await laBaseAceptaElTipo('matching')).toBe(true)
  })

  it('un error pasajero: false, avisa y no se recuerda (el siguiente pedido pregunta de nuevo)', async () => {
    sqlMock.mockRejectedValueOnce(Object.assign(new Error('timeout'), { code: '57014' }))
    expect(await laBaseAceptaElTipo('matching')).toBe(false)
    expect(captureRouteFailure).toHaveBeenCalledTimes(1)
    sqlMock.mockResolvedValue(NUEVO)
    expect(await laBaseAceptaElTipo('matching')).toBe(true)
    expect(sqlMock).toHaveBeenCalledTimes(2)
  })
})
