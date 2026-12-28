import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { MAXIMO_DE_IDS_POR_RETIRO, MAXIMO_DEL_DETALLE_DE_RETIRO, motivoDeNoAptaParaElBanco, textoDelRetiro, type MotivoDeRetiro } from '@/lib/programas-compartidos-banco'
import { BANCO_DEL_PROGRAMA as T } from '@/lib/textos'
import { ejecutar, ejecutarNoAptas, leerArgumentos, leerFilas, motivoDeLaFila, type Deps, type OpcionesNoAptas } from './retirar-del-banco'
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
    expect(motivoDeLaFila(fila(1, 'numeric', 'otro', 'm2: caso inventado'))).toBe('Retirada por el admin: M2: caso inventado')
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
  it('trae las 2 cortas de la medición del 28/12, con su origen M2 en el motivo', () => {
    const filas = leerFilas(readFileSync(join(__dirname, '..', 'docs', 'calidad', 'm2-retiros-2026-12-28.json'), 'utf8'))
    expect(filas.map((f) => [f.id, f.tipo, f.motivo])).toEqual([[1415, 'short_answer', 'confusa'], [1604, 'short_answer', 'confusa']])
    for (const f of filas) expect(motivoDeLaFila(f)).toBe(`Retirada por el admin: M2: ${T.varias.motivos.confusa} · consigna ambigua en la medición del 28/12 (solo lo armado ese día)`)
  })
})

// ─── --no-aptas (C470) ───────────────────────────────────────────────────────

const comun = (id: number) => ({ id: `q${id}`, topic: 't', topicName: 'Tema', question: `ENUNCIADO-${id}: ¿cuánto es ${id} más ${id}?`, explanation: 'Se suma.' })
const apta = (id: number) => ({ ...comun(id), type: 'numeric', correctAnswer: 2 * id })
const abierta = (id: number) => ({ ...comun(id), type: 'short_answer', question: `Nombrá un ejemplo de ENUNCIADO-${id}.`, acceptedAnswers: ['uno'] })

const delBanco = (id: number, programa: number, pregunta: Record<string, unknown>) => ({
  id, programa_id: programa, programa_slug: `programa-${programa}`, programa_nombre: `Materia ${programa}`, tipo: String(pregunta.type), pregunta, estado: 'activa',
})
/** `n` preguntas de un programa desde el id `desde`, de las cuales las primeras `malas` no son aptas. */
const programa = (id: number, desde: number, n: number, malas: number) =>
  Array.from({ length: n }, (_, i) => delBanco(desde + i, id, i < malas ? abierta(desde + i) : apta(desde + i)))

const opciones = (o: Partial<OpcionesNoAptas> = {}): OpcionesNoAptas => ({ aplicar: false, programa: null, aceptarMasDel40: false, salida: null, ...o })

function armarBanco(base: ReturnType<typeof delBanco>[]) {
  const consultas: { sql: string; valores: unknown[] }[] = []
  const sql = ((partes: TemplateStringsArray, ...valores: unknown[]) => {
    const q = partes.join('?')
    consultas.push({ sql: q, valores })
    if (/^\s*SELECT/i.test(q)) return Promise.resolve(base.filter((f) => f.estado === 'activa').map((f) => ({ ...f })))
    const [ids, , tipos] = valores as [number[], string[], string[]]
    const cambian = base.filter((f) => f.estado === 'activa' && ids.some((id, i) => id === f.id && tipos[i] === f.tipo))
    for (const f of cambian) f.estado = 'retirada'
    return Promise.resolve(cambian.map((f) => ({ id: f.id })))
  }) as unknown as Sql
  const lineas: string[] = []
  const guardados: { ruta: string; contenido: string }[] = []
  const d: Deps = { sql, log: (m) => lineas.push(m), guardar: (ruta, contenido) => guardados.push({ ruta, contenido }) }
  const updates = () => consultas.filter((c) => /UPDATE/.test(c.sql))
  return { d, consultas, updates, lineas, guardados, salida: () => lineas.join('\n') }
}

const MOTIVO = textoDelRetiro('otro', 'G1 · reglas de L31: corta-abierta') as string

describe('--no-aptas · argumentos', () => {
  it('por defecto va en seco, sobre todos los programas y sin JSON', () => {
    expect(leerArgumentos(['--no-aptas', '--env=staging'])).toEqual({ noAptas: true, ...opciones() })
    expect(leerArgumentos(['--no-aptas', '--programa=algebra', '--aplicar', '--aceptar-mas-del-40'])).toEqual({
      noAptas: true, ...opciones({ programa: 'algebra', aplicar: true, aceptarMasDel40: true }),
    })
  })
  it('--archivo junto con --no-aptas es un error', () => {
    expect(() => leerArgumentos(['--no-aptas', '--archivo=x.json'])).toThrow(/--archivo.*--no-aptas/)
    expect(() => leerArgumentos(['--archivo=x.json', '--no-aptas'])).toThrow(/--archivo.*--no-aptas/)
  })
  it('las opciones del modo no van con --archivo, y no se aceptan vacías', () => {
    for (const a of ['--programa=1', '--aceptar-mas-del-40', `--salida=${tmpdir()}`]) {
      expect(() => leerArgumentos(['--archivo=x.json', a])).toThrow(/--no-aptas/)
    }
    expect(() => leerArgumentos(['--no-aptas', '--programa='])).toThrow()
    expect(() => leerArgumentos(['--no-aptas', '--salida='])).toThrow()
  })
  it('--salida tiene que estar fuera del repo', () => {
    expect(() => leerArgumentos(['--no-aptas', `--salida=${join(__dirname, '..', 'docs')}`])).toThrow(/repo/)
    expect(leerArgumentos(['--no-aptas', `--salida=${join(tmpdir(), 'x')}`])).toMatchObject({ salida: join(tmpdir(), 'x') })
  })
})

describe('--no-aptas · ejecutar', () => {
  const base = () => [...programa(1, 1, 10, 2), ...programa(2, 101, 5, 0)]

  it('las preguntas del caso son lo que dicen ser', () => {
    expect(motivoDeNoAptaParaElBanco(apta(3))).toBeNull()
    expect(motivoDeNoAptaParaElBanco(abierta(3))).toBe('corta-abierta')
  })

  it('en seco no escribe y cuenta por programa, tipo y motivo, con los ids', async () => {
    const a = armarBanco(base())
    const r = await ejecutarNoAptas(opciones(), a.d)
    expect(a.updates()).toHaveLength(0)
    expect(a.consultas).toHaveLength(1)
    expect(a.consultas[0].sql).toMatch(/estado = 'activa'/)
    expect(r).toEqual({ aRetirar: [1, 2], retiradas: 0, excedidos: [] })
    expect(a.salida()).toContain('programa 1 (Materia 1): 2 de 10 activas (20.0 %)')
    expect(a.salida()).toContain('programa 2 (Materia 2): 0 de 5 activas (0.0 %)')
    expect(a.salida()).toContain('Por tipo: short_answer 2')
    expect(a.salida()).toContain('Por motivo: corta-abierta 2')
    expect(a.salida()).toContain('programa 1 · corta-abierta: 1, 2')
    expect(a.salida()).toContain('--aplicar')
    expect(a.guardados).toHaveLength(0)
  })

  it('aplicado: una sentencia, con los motivos y los tipos; las aptas no se tocan; repetirlo da 0', async () => {
    const tabla = base()
    const a = armarBanco(tabla)
    const r = await ejecutarNoAptas(opciones({ aplicar: true }), a.d)
    expect(r.retiradas).toBe(2)
    expect(a.updates()).toHaveLength(1)
    const u = a.updates()[0]
    expect(u.valores).toEqual([[1, 2], [MOTIVO, MOTIVO], ['short_answer', 'short_answer']])
    expect(u.sql).toMatch(/r\(id, motivo, tipo\)/)
    expect(u.sql).toMatch(/b\.tipo = r\.tipo/)
    expect(u.sql).toMatch(/b\.estado = 'activa'/)
    expect(u.sql).not.toMatch(/DELETE|banco_programa_servidas/)
    expect(tabla.filter((f) => f.estado === 'retirada').map((f) => f.id)).toEqual([1, 2])
    expect(a.salida()).toContain('Retiradas: 2 de 2')

    const otra = armarBanco(tabla)
    expect(await ejecutarNoAptas(opciones({ aplicar: true }), otra.d)).toMatchObject({ aRetirar: [], retiradas: 0 })
    expect(otra.updates()).toHaveLength(0)
  })

  it('con más del tope por vez, escribe una sola vez por lote', async () => {
    const n = MAXIMO_DE_IDS_POR_RETIRO + 1
    const a = armarBanco(programa(1, 1, n * 3, n))
    const r = await ejecutarNoAptas(opciones({ aplicar: true }), a.d)
    expect(r.retiradas).toBe(n)
    expect(a.updates().map((u) => (u.valores[0] as number[]).length)).toEqual([MAXIMO_DE_IDS_POR_RETIRO, 1])
    for (const u of a.updates()) {
      const [ids, motivos, tipos] = u.valores as [number[], string[], string[]]
      expect(motivos).toEqual(ids.map(() => MOTIVO))
      expect(tipos).toEqual(ids.map(() => 'short_answer'))
    }
  })

  /** Que el UPDATE número `cual` falle: los anteriores quedan escritos. */
  const fallarEnElLote = (d: Deps, cual: number) => {
    const sql = d.sql as unknown as (p: TemplateStringsArray, ...v: unknown[]) => unknown
    let lotes = 0
    d.sql = ((partes: TemplateStringsArray, ...valores: unknown[]) => {
      if (/UPDATE/.test(partes.join('?')) && ++lotes === cual) return Promise.reject(new Error('se cortó la base'))
      return sql(partes, ...valores)
    }) as unknown as Sql
  }

  it('si un lote falla a mitad, el error dice cuántas quedaron retiradas y el JSON también', async () => {
    const n = MAXIMO_DE_IDS_POR_RETIRO + 1
    const a = armarBanco(programa(1, 1, n * 3, n))
    fallarEnElLote(a.d, 2)
    await expect(ejecutarNoAptas(opciones({ aplicar: true, salida: join(tmpdir(), 'x') }), a.d)).rejects.toThrow(
      new RegExp(`quedaron ${MAXIMO_DE_IDS_POR_RETIRO} retiradas; volvé a correr.*se cortó la base`),
    )
    const ultimo = a.guardados[a.guardados.length - 1]
    expect(ultimo.ruta).toBe(a.guardados[0].ruta)
    expect(JSON.parse(ultimo.contenido).retiradas).toBe(MAXIMO_DE_IDS_POR_RETIRO)
  })

  it('al terminar, el mismo JSON se reescribe con las retiradas', async () => {
    const a = armarBanco(base())
    await ejecutarNoAptas(opciones({ aplicar: true, salida: join(tmpdir(), 'x') }), a.d)
    expect(a.guardados.map((g) => g.ruta)).toEqual([a.guardados[0].ruta, a.guardados[0].ruta])
    expect(JSON.parse(a.guardados[1].contenido)).toMatchObject({ retiradas: 2, activas: 15 })
    expect(a.guardados[1].contenido).not.toContain('ENUNCIADO')
  })

  it('--programa revisa solo ese, por id o por slug', async () => {
    for (const p of ['2', 'programa-2']) {
      const a = armarBanco([...programa(1, 1, 10, 2), ...programa(2, 101, 5, 1)])
      expect((await ejecutarNoAptas(opciones({ programa: p, aplicar: true }), a.d)).aRetirar).toEqual([101])
      expect(a.salida()).not.toContain('Materia 1')
    }
    const a = armarBanco(base())
    await ejecutarNoAptas(opciones({ programa: 'no-esta' }), a.d)
    expect(a.salida()).toMatch(/no-esta.*id o el slug/)
  })

  it('más del 40 % de un programa: en seco avisa', async () => {
    const a = armarBanco([...programa(1, 1, 10, 1), ...programa(2, 101, 10, 5)])
    const r = await ejecutarNoAptas(opciones(), a.d)
    expect(r.excedidos).toEqual([2])
    expect(a.salida()).toMatch(/programa 2 .*40 %/)
    expect(a.salida()).toContain('--aceptar-mas-del-40')
  })

  it('más del 40 %: con --aplicar se niega y no escribe nada, tampoco en los otros programas', async () => {
    const tabla = [...programa(1, 1, 10, 1), ...programa(2, 101, 10, 5)]
    const a = armarBanco(tabla)
    await expect(ejecutarNoAptas(opciones({ aplicar: true }), a.d)).rejects.toThrow(/--aceptar-mas-del-40/)
    expect(a.updates()).toHaveLength(0)
    expect(tabla.every((f) => f.estado === 'activa')).toBe(true)
  })

  it('justo el 40 % no frena', async () => {
    const a = armarBanco(programa(1, 1, 10, 4))
    expect((await ejecutarNoAptas(opciones({ aplicar: true }), a.d)).retiradas).toBe(4)
  })

  it('--aceptar-mas-del-40 deja pasar', async () => {
    const a = armarBanco(programa(1, 1, 10, 5))
    expect((await ejecutarNoAptas(opciones({ aplicar: true, aceptarMasDel40: true }), a.d)).retiradas).toBe(5)
  })

  it('el JSON es opcional, lleva ids y motivos y no trae el texto', async () => {
    const a = armarBanco(base())
    await ejecutarNoAptas(opciones({ salida: join(tmpdir(), 'x') }), a.d)
    expect(a.guardados).toHaveLength(1)
    expect(a.guardados[0].ruta.startsWith(join(tmpdir(), 'x'))).toBe(true)
    expect(JSON.parse(a.guardados[0].contenido).retiros).toEqual([
      { id: 1, programaId: 1, tipo: 'short_answer', motivo: 'corta-abierta' },
      { id: 2, programaId: 1, tipo: 'short_answer', motivo: 'corta-abierta' },
    ])
    expect(a.guardados[0].contenido).not.toContain('ENUNCIADO')
  })

  it('la consola nunca imprime el texto de ninguna pregunta', async () => {
    const a = armarBanco(base())
    const consola = (['log', 'warn', 'error', 'info'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}))
    await ejecutarNoAptas(opciones({ aplicar: true }), a.d)
    expect(a.salida()).not.toContain('ENUNCIADO')
    expect(JSON.stringify(consola.flatMap((c) => c.mock.calls))).not.toContain('ENUNCIADO')
    for (const c of consola) c.mockRestore()
  })
})
