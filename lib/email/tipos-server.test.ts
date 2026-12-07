import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ def: "CHECK ((tipo = ANY (ARRAY['bienvenida_1'::text, 'practico'::text, 'semanal'::text])))", consultas: 0, falla: false }))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async () => {
    m.consultas++
    if (m.falla) throw new Error('caída')
    return [{ definicion: m.def }]
  }),
}))

import { elCheckAceptaElTipo, olvidarElCheckDeMails, pideLa065, tiposDeLaDefinicion } from './tipos-server'

const COMPLETA = "CHECK ((tipo = ANY (ARRAY['semanal'::text, 'resumen_lunes'::text, 'invitado_sin_entrar'::text, 'examen_cerca'::text, 'alerta_gasto'::text])))"

beforeEach(() => {
  olvidarElCheckDeMails()
  m.consultas = 0
  m.falla = false
  m.def = "CHECK ((tipo = ANY (ARRAY['bienvenida_1'::text, 'practico'::text, 'semanal'::text])))"
})

describe('la válvula de la 065', () => {
  it('lee los tipos de la definición', () => {
    expect(tiposDeLaDefinicion(COMPLETA)).toContain('examen_cerca')
  })
  it('los tipos de siempre no consultan nada', async () => {
    expect(pideLa065('semanal')).toBe(false)
    expect(await elCheckAceptaElTipo('semanal')).toBe(true)
    expect(m.consultas).toBe(0)
  })
  it('sin la 065 los nuevos no pasan, y no se insiste con la consulta unos minutos', async () => {
    expect(await elCheckAceptaElTipo('examen_cerca', 1000)).toBe(false)
    expect(await elCheckAceptaElTipo('invitado_sin_entrar', 2000)).toBe(false)
    expect(m.consultas).toBe(1)
  })
  it('después de la 065 pasan y se recuerda el sí', async () => {
    expect(await elCheckAceptaElTipo('examen_cerca', 1000)).toBe(false)
    m.def = COMPLETA
    expect(await elCheckAceptaElTipo('examen_cerca', 1000 + 6 * 60 * 1000)).toBe(true)
    expect(await elCheckAceptaElTipo('alerta_gasto', 9e12)).toBe(true)
    expect(m.consultas).toBe(2)
  })
  it('si la consulta falla, no pasan (y se reintenta a los segundos)', async () => {
    m.falla = true
    expect(await elCheckAceptaElTipo('examen_cerca', 1000)).toBe(false)
    expect(await elCheckAceptaElTipo('examen_cerca', 2000)).toBe(false)
    expect(m.consultas).toBe(1)
    m.falla = false
    m.def = COMPLETA
    expect(await elCheckAceptaElTipo('examen_cerca', 20_000)).toBe(true)
  })
})
