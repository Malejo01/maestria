import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQE5.1 (J6) · Borrar la cuenta y volver no devuelve los beneficios ya usados. */
type Consulta = { texto: string; valores: unknown[] }
const m = vi.hoisted(() => ({ filas: {} as Record<string, unknown[] | Error>, transacciones: [] as unknown[][], avisos: 0 }))
vi.mock('@/lib/db', () => {
  const sql = (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?').replace(/\s+/g, ' ').trim()
    const responder = () => {
      const clave = Object.keys(m.filas).find((k) => texto.includes(k))
      const r = clave ? m.filas[clave] : []
      if (r instanceof Error) throw r
      return r
    }
    return { texto, valores, then: (si: (f: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve().then(responder).then(si, no) }
  }
  sql.transaction = async (consultas: unknown[]) => { m.transacciones.push(consultas); return [] }
  return { sql }
})
vi.mock('@/lib/observability', () => ({ captureRouteFailure: () => { m.avisos++ } }))

import { beneficiosAntesDeBorrar, beneficiosDeAntes, consultaDeLoGuardado, consultasQueConservanLosBeneficios, recuperarBeneficiosAlVolver } from './beneficios-de-cuentas-borradas-server'
import { marcaDeCuentaBorrada } from './marca-de-cuenta-borrada'

beforeEach(() => {
  m.filas = {}
  m.transacciones = []
  m.avisos = 0
})

describe('beneficiosAntesDeBorrar', () => {
  it('junta códigos, pago y materias, con lo que ya traía de otra cuenta borrada', async () => {
    m.filas = {
      'FROM codigos_descuento_usos': [{ codigo_id: 4, primer_uso_el: '2026-12-01T12:00:00Z', canje: true }, { codigo_id: 5, primer_uso_el: '2026-12-02T12:00:00Z', canje: false }],
      'SELECT pago_antes': [{ pago_antes: true, materias_de_antes: 2 }],
      'FROM teacher_programs': [{ n: 1 }],
    }
    expect(await beneficiosAntesDeBorrar('u1')).toEqual({ codigos: [{ id: 4, el: '2026-12-01T12:00:00.000Z', canje: true }, { id: 5, el: '2026-12-02T12:00:00.000Z' }], pago: true, materias: 3 })
  })
  it('sin nada usado queda vacío y no se guarda ninguna fila', async () => {
    const b = await beneficiosAntesDeBorrar('u1')
    expect(b).toEqual({})
    expect(consultasQueConservanLosBeneficios('ana@example.com', b)).toEqual([])
    expect(consultasQueConservanLosBeneficios(null, { pago: true })).toEqual([])
  })
  it('si una lectura falla, el resto se conserva, se avisa y no lanza', async () => {
    m.filas = { 'FROM codigos_descuento_usos': new Error('caída'), 'FROM pagos': [{}] }
    expect(await beneficiosAntesDeBorrar('u1')).toEqual({ pago: true })
    expect(m.avisos).toBe(1)
  })
  it('lo guardado no lleva el email', () => {
    const consultas = consultasQueConservanLosBeneficios('ana@example.com', { pago: true }) as unknown as Consulta[]
    expect(consultas[0].valores).toEqual([marcaDeCuentaBorrada('ana@example.com'), '{"pago":true}'])
  })
})

describe('recuperarBeneficiosAlVolver', () => {
  it('sin nada guardado no abre una transacción', async () => {
    await recuperarBeneficiosAlVolver('u2', 'ana@example.com')
    expect(m.transacciones).toHaveLength(0)
  })
  it('con algo guardado lo pasa a la cuenta nueva y después lo olvida', async () => {
    m.filas = { 'SELECT 1 FROM cuentas_borradas': [{}] }
    await recuperarBeneficiosAlVolver('u2', ' ANA@example.com')
    const textos = (m.transacciones[0] as Consulta[]).map((c) => c.texto)
    expect(textos[0]).toContain('FOR UPDATE')
    const olvida = textos.findIndex((t) => t.startsWith("UPDATE cuentas_borradas SET beneficios = '{}'"))
    expect(textos.findIndex((t) => t.startsWith('INSERT INTO codigos_descuento_usos'))).toBeLessThan(olvida)
    expect(textos.findIndex((t) => t.startsWith('UPDATE users u'))).toBeLessThan(olvida)
  })
  it.each([['42P01', 0], ['42703', 0], ['08006', 1]])('con el error %s no impide entrar', async (code, avisos) => {
    m.filas = { 'SELECT 1 FROM cuentas_borradas': Object.assign(new Error('x'), { code }) }
    await expect(recuperarBeneficiosAlVolver('u2', 'a@x.com')).resolves.toBeUndefined()
    expect(m.avisos).toBe(avisos)
  })
})

describe('el plazo de un año (O6)', () => {
  it('mirar qué hay olvida lo que ya venció, de cualquiera, y no devuelve lo vencido', () => {
    const { texto, valores } = consultaDeLoGuardado('m') as unknown as Consulta
    expect(texto).toMatch(/UPDATE cuentas_borradas SET beneficios = '\{\}'::jsonb WHERE beneficios <> '\{\}'::jsonb AND borrada_el <= /)
    expect(texto).toMatch(/SELECT 1 FROM cuentas_borradas WHERE marca = \? .*AND borrada_el > /)
    expect(valores).toEqual([365, 'm', 365])
  })
  it('borrar otra vez la cuenta vuelve a contar el año', () => {
    const [c] = consultasQueConservanLosBeneficios('ana@example.com', { pago: true }) as unknown as Consulta[]
    expect(c.texto).toContain('SET borrada_el = NOW()')
  })
})

describe('beneficiosDeAntes', () => {
  it('lee lo de la cuenta; vacío sin la 088 o si falla', async () => {
    m.filas = { 'SELECT pago_antes': [{ pago_antes: true, materias_de_antes: 2 }] }
    expect(await beneficiosDeAntes('u2')).toEqual({ pago: true, materias: 2 })
    m.filas = { 'SELECT pago_antes': Object.assign(new Error('x'), { code: '42703' }) }
    expect(await beneficiosDeAntes('u2')).toEqual({ pago: false, materias: 0 })
    expect(m.avisos).toBe(0)
  })
})

describe('088', () => {
  it('la columna que prende la app va última', () => {
    const ddl = readFileSync('scripts/088-beneficios-de-cuentas-borradas.sql', 'utf8').replace(/--.*$/gm, '').trim().split(';').filter((s) => s.trim())
    expect(ddl).toHaveLength(3)
    expect(ddl[2]).toContain('beneficios JSONB')
  })
})
