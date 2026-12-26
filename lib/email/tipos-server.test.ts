import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ extra: null as string | null, def: "CHECK ((tipo = ANY (ARRAY['bienvenida_1'::text, 'practico'::text, 'semanal'::text])))", consultas: 0, falla: false }))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async () => {
    m.consultas++
    if (m.falla) throw new Error('caída')
    return [{ definicion: m.def }, ...(m.extra ? [{ definicion: m.extra }] : [])]
  }),
}))

import { elCheckAceptaElTipo, olvidarElCheckDeMails, pideLa065, pideLa083, tiposDeLaDefinicion, TIPOS_QUE_PIDEN_LA_065, TIPOS_QUE_PIDEN_LA_083 } from './tipos-server'

const COMPLETA = "CHECK ((tipo = ANY (ARRAY['semanal'::text, 'resumen_lunes'::text, 'invitado_sin_entrar'::text, 'examen_cerca'::text, 'alerta_gasto'::text])))"

beforeEach(() => {
  olvidarElCheckDeMails()
  m.consultas = 0
  m.falla = false
  m.extra = null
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

describe('la válvula y la 065 dicen lo mismo', () => {
  const sql065 = readFileSync(join(process.cwd(), 'scripts', '065-tipos-de-mail-ay.sql'), 'utf8')
  const dentroDelCheck = sql065.slice(sql065.indexOf('tipo IN ('), sql065.indexOf(') NOT VALID'))
  const literales = [...dentroDelCheck.matchAll(/'([a-z0-9_]+)'/g)].map((x) => x[1])
  it('TIPOS_QUE_PIDEN_LA_065 son exactamente los tipos que la 065 agrega al CHECK de la 054', () => {
    const de054 = ['bienvenida_1', 'bienvenida_2', 'bienvenida_3', 'practico', 'semanal']
    expect(literales.filter((t) => !de054.includes(t)).sort()).toEqual([...TIPOS_QUE_PIDEN_LA_065].sort())
    for (const t of de054) expect(literales).toContain(t)
  })
  it('la 054 sigue listando sólo los cinco de siempre', () => {
    const s054 = readFileSync(join(process.cwd(), 'scripts', '054-mails-al-docente.sql'), 'utf8')
    expect([...s054.matchAll(/tipo IN \(([^)]*)\)/g)][0][1].match(/'[a-z0-9_]+'/g)).toHaveLength(5)
  })
  it('agrega el CHECK nuevo NOT VALID antes de borrar el viejo, y lo valida al final (sin hueco)', () => {
    const orden = ['ADD CONSTRAINT mails_enviados_tipo_check_ay', ') NOT VALID;', 'DROP CONSTRAINT IF EXISTS mails_enviados_tipo_check;', 'VALIDATE CONSTRAINT mails_enviados_tipo_check_ay'].map((x) => sql065.indexOf(x))
    expect(orden.every((n) => n >= 0)).toBe(true)
    expect([...orden].sort((a, b) => a - b)).toEqual(orden)
  })
  it('con el viejo y el nuevo conviviendo, vale la intersección: un tipo que el viejo no acepta no pasa', async () => {
    m.def = COMPLETA
    m.extra = "CHECK ((tipo = ANY (ARRAY['semanal'::text, 'practico'::text])))"
    expect(await elCheckAceptaElTipo('examen_cerca', 1000)).toBe(false)
  })
})

describe('la válvula de la 083 (COM8a): materia_publicada', () => {
  const CON_065 = "CHECK ((tipo = ANY (ARRAY['semanal'::text, 'resumen_lunes'::text, 'invitado_sin_entrar'::text, 'examen_cerca'::text, 'alerta_gasto'::text])))"
  const CON_083 = "CHECK ((tipo = ANY (ARRAY['semanal'::text, 'resumen_lunes'::text, 'invitado_sin_entrar'::text, 'examen_cerca'::text, 'alerta_gasto'::text, 'materia_publicada'::text])))"
  it('es el único tipo que pide la 083, y la 065 no lo incluye', () => {
    expect([...TIPOS_QUE_PIDEN_LA_083]).toEqual(['materia_publicada'])
    expect(pideLa083('materia_publicada')).toBe(true)
    expect(pideLa083('examen_cerca')).toBe(false)
    expect(pideLa065('materia_publicada')).toBe(false)
  })
  it('da false hasta que el CHECK lo nombra, aunque la 065 ya esté', async () => {
    m.def = CON_065
    expect(await elCheckAceptaElTipo('materia_publicada', 1000)).toBe(false)
    // con la 065 completa, los tipos de la 065 se siguen recordando para siempre
    expect(await elCheckAceptaElTipo('examen_cerca', 1000)).toBe(true)
  })
  it('después de la 083 pasa (se vuelve a mirar pasados unos minutos) y se recuerda para siempre', async () => {
    m.def = CON_065
    expect(await elCheckAceptaElTipo('materia_publicada', 1000)).toBe(false)
    expect(m.consultas).toBe(1)
    m.def = CON_083
    expect(await elCheckAceptaElTipo('materia_publicada', 1000 + 6 * 60 * 1000)).toBe(true)
    expect(await elCheckAceptaElTipo('materia_publicada', 9e12)).toBe(true)
    expect(m.consultas).toBe(2)
  })
  it('con el viejo y el nuevo conviviendo, vale la intersección', async () => {
    m.def = CON_083
    m.extra = CON_065
    expect(await elCheckAceptaElTipo('materia_publicada', 1000)).toBe(false)
  })
  it('si la consulta falla, no pasa', async () => {
    m.falla = true
    expect(await elCheckAceptaElTipo('materia_publicada', 1000)).toBe(false)
  })
  it('la 083 nombra exactamente los de la 065 más el de la 083', () => {
    const sql = readFileSync(join(process.cwd(), 'scripts', '083-aviso-de-materia-publicada.sql'), 'utf8').replace(/--.*$/gm, '')
    const dentro = sql.slice(sql.indexOf('tipo IN ('), sql.indexOf(') NOT VALID'))
    const literales = [...dentro.matchAll(/'([a-z0-9_]+)'/g)].map((x) => x[1])
    expect(literales).toContain('materia_publicada')
    for (const t of TIPOS_QUE_PIDEN_LA_065) expect(literales).toContain(t)
  })
})
