import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MAXIMO_DE_IDS_POR_RETIRO, MAXIMO_DEL_DETALLE_DE_RETIRO, type MotivoDeRetiro } from '@/lib/programas-compartidos-banco'
import { BANCO_DEL_PROGRAMA as T } from '@/lib/textos'
import { ejecutar, leerArgumentos, leerFilas, motivoDeLaFila, type Deps } from './retirar-del-banco'
import type { Sql } from './lib/db-target'

const fila = (id: number, tipo = 'short_answer', motivo: MotivoDeRetiro = 'confusa', detalle = 'F8: caso inventado') => ({ id, tipo, motivo, detalle })
const enLaBase = (id: number, tipo = 'short_answer', estado = 'activa') => ({ id, tipo, estado, pregunta: { question: `ENUNCIADO-${id}` } })

function armar(base: ReturnType<typeof enLaBase>[]) {
  const consultas: { sql: string; valores: unknown[] }[] = []
  const sql = ((partes: TemplateStringsArray, ...valores: unknown[]) => {
    const q = partes.join('?')
    consultas.push({ sql: q, valores })
    if (/^\s*SELECT/i.test(q)) return Promise.resolve(base.filter((f) => (valores[0] as number[]).includes(f.id)))
    const [ids, , tipos] = valores as [number[], string[], string[]]
    const cambian = base.filter((f) => f.estado === 'activa' && ids.some((id, i) => id === f.id && tipos[i] === f.tipo))
    for (const f of cambian) f.estado = 'retirada'
    return Promise.resolve(cambian.map((f) => ({ id: f.id })))
  }) as unknown as Sql
  const lineas: string[] = []
  const d: Deps = { sql, log: (m) => lineas.push(m) }
  const updates = () => consultas.filter((c) => /UPDATE/.test(c.sql))
  return { d, consultas, updates, lineas, salida: () => lineas.join('\n') }
}

describe('argumentos', () => {
  it('pide el archivo y por defecto va en seco', () => {
    expect(leerArgumentos(['--archivo=x.json', '--env=staging'])).toEqual({ archivo: 'x.json', aplicar: false })
    expect(leerArgumentos(['--archivo=x.json', '--aplicar']).aplicar).toBe(true)
    expect(() => leerArgumentos([])).toThrow()
    expect(() => leerArgumentos(['--archivo=x.json', '--aplicar=si'])).toThrow()
  })
})

describe('el archivo', () => {
  it('rechaza lo mal formado, los ids repetidos y un motivo que no existe', () => {
    for (const malo of ['{}', '[]', '[{"id":"1","tipo":"numeric","motivo":"clave"}]', JSON.stringify([fila(1), fila(1)]), JSON.stringify([fila(1, 'numeric', 'porque si' as MotivoDeRetiro)]), JSON.stringify([{ id: 1, tipo: 'numeric', motivo: 'otro' }]), 'no es json']) {
      expect(() => leerFilas(malo)).toThrow()
    }
  })
  it('se niega con más ids que el tope', () => {
    const filas = Array.from({ length: MAXIMO_DE_IDS_POR_RETIRO + 1 }, (_, i) => fila(i + 1))
    expect(() => leerFilas(JSON.stringify(filas))).toThrow(String(MAXIMO_DE_IDS_POR_RETIRO))
    expect(leerFilas(JSON.stringify(filas.slice(1)))).toHaveLength(MAXIMO_DE_IDS_POR_RETIRO)
  })
})

describe('el motivo', () => {
  it('se arma como en el admin, con F8, el motivo elegido y el detalle', () => {
    expect(motivoDeLaFila(fila(1, 'true_false', 'clave', 'F8: caso inventado'))).toBe(`Retirada por el admin: F8: ${T.varias.motivos.clave} · caso inventado`)
    expect(motivoDeLaFila(fila(1, 'numeric', 'otro', 'caso inventado'))).toBe('Retirada por el admin: F8: caso inventado')
  })
  it('corta el detalle en el máximo', () => {
    const texto = motivoDeLaFila(fila(1, 'numeric', 'confusa', 'x'.repeat(500)))
    expect(texto).toHaveLength('Retirada por el admin: '.length + MAXIMO_DEL_DETALLE_DE_RETIRO)
  })
})

describe('ejecutar', () => {
  const filas = [fila(1), fila(2, 'true_false', 'clave'), fila(3, 'numeric'), fila(4), fila(5)]
  const base = () => [enLaBase(1), enLaBase(2, 'true_false'), enLaBase(3, 'multiple_choice'), enLaBase(4, 'short_answer', 'retirada')]

  it('en seco no escribe y lista por id qué hay y qué haría', async () => {
    const a = armar(base())
    const r = await ejecutar(filas, false, a.d)
    expect(a.updates()).toHaveLength(0)
    expect(a.consultas).toHaveLength(1)
    expect(r).toEqual({ aRetirar: [1, 2], retiradas: 0, noCoinciden: [3], yaRetiradas: [4], noExisten: [5] })
    expect(a.salida()).toContain(`id 1 · short_answer · activa · se retiraría con «${motivoDeLaFila(filas[0])}»`)
    expect(a.salida()).toMatch(/id 3 · multiple_choice · activa · el archivo dice numeric/)
    expect(a.salida()).toMatch(/id 4 · short_answer · retirada/)
    expect(a.salida()).toMatch(/id 5 · no existe/)
    expect(a.salida()).toContain('--aplicar')
  })

  it('aplicado: una sola sentencia, solo las activas cuyo tipo coincide, cada una con su motivo; repetirlo cambia 0', async () => {
    const tabla = base()
    const a = armar(tabla)
    const r = await ejecutar(filas, true, a.d)
    expect(r.retiradas).toBe(2)
    expect(a.updates()).toHaveLength(1)
    expect(a.updates()[0].sql).toMatch(/SET estado = 'retirada'/)
    expect(a.updates()[0].sql).toMatch(/estado = 'activa'/)
    expect(a.updates()[0].sql).not.toMatch(/DELETE|banco_programa_servidas/)
    expect(a.updates()[0].valores).toEqual([[1, 2], [motivoDeLaFila(filas[0]), motivoDeLaFila(filas[1])], ['short_answer', 'true_false']])
    expect(a.updates()[0].sql).toMatch(/r\(id, motivo, tipo\)/)
    expect(a.updates()[0].sql).toMatch(/b\.tipo = r\.tipo/)
    expect(tabla.map((f) => f.estado)).toEqual(['retirada', 'retirada', 'activa', 'retirada'])
    expect(a.salida()).toContain('Retiradas: 2 de 2')

    const otra = armar(tabla)
    expect((await ejecutar(filas, true, otra.d)).retiradas).toBe(0)
    expect(otra.updates()).toHaveLength(0)
  })

  it('si el tipo cambia entre la lectura y la escritura, el UPDATE no la retira', async () => {
    const tabla = base()
    const a = armar(tabla)
    const sql = a.d.sql
    a.d.sql = ((partes: TemplateStringsArray, ...valores: unknown[]) => {
      if (/UPDATE/.test(partes.join('?'))) tabla[0].tipo = 'numeric'
      return (sql as unknown as (p: TemplateStringsArray, ...v: unknown[]) => unknown)(partes, ...valores)
    }) as unknown as Sql
    expect((await ejecutar(filas, true, a.d)).retiradas).toBe(1)
    expect(tabla[0].estado).toBe('activa')
  })

  it('nunca imprime el texto de las preguntas', async () => {
    const a = armar(base())
    await ejecutar(filas, true, a.d)
    expect(a.salida()).not.toContain('ENUNCIADO')
    expect(a.consultas[0].sql).not.toMatch(/\bpregunta\b|\*/)
  })
})

describe('el script y su archivo de F8', () => {
  it('pasa por db-target, sin abrir la base por su cuenta', () => {
    const fuente = readFileSync(join(__dirname, 'retirar-del-banco.ts'), 'utf8')
    expect(fuente).toContain('resolveDbTarget')
    expect(fuente).not.toMatch(/\bneon\(|DATABASE_URL/)
  })
  it('trae las 15 de F8, con su tipo y motivo', () => {
    const filas = leerFilas(readFileSync(join(__dirname, '..', 'docs', 'calidad', 'f8-retiros-2026-12-28.json'), 'utf8'))
    const de = (tipo: string) => filas.filter((f) => f.tipo === tipo).map((f) => f.id)
    expect(de('short_answer')).toEqual([64, 50, 163, 586, 1242, 289, 34, 517, 279, 859, 489])
    expect(de('true_false')).toEqual([93, 466])
    expect(de('numeric')).toEqual([1150, 960])
    for (const f of filas) expect(f.motivo).toBe(f.tipo === 'true_false' ? 'clave' : 'confusa')
    for (const f of filas) expect(motivoDeLaFila(f)).toMatch(/^Retirada por el admin: F8: /)
  })
})
