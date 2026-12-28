import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const { sqlMock, consultaDeCostos, capturar } = vi.hoisted(() => ({ sqlMock: vi.fn(), consultaDeCostos: vi.fn(), capturar: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: Object.assign(sqlMock, { query: consultaDeCostos }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: capturar }))

import {
  calibracionDelBanco,
  costosDelBanco,
  ultimosLotesDelPrograma,
  marcarServidas,
  olvidarLa080,
  preguntasDelTema,
  retirar,
  servidasDe,
  stockDelPrograma,
  sumarAlBanco,
  tieneLa080,
  type PreguntaParaSumar,
  preguntasRetiradasDelPrograma,
} from './programas-compartidos-banco-server'

const texto = (llamada: unknown[]) => (llamada[0] as TemplateStringsArray).join('?')

/** Una base simulada en memoria, dispatch por el texto de la consulta. */
function baseSimulada(opciones: { con080?: boolean; firmasDelTema?: string[] } = {}) {
  const huellas = new Set<string>()
  let proximoId = 1
  const insertadas: unknown[][] = []
  sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const q = partes.join('?')
    if (q.includes('to_regclass')) {
      return opciones.con080 === false ? [{ preguntas: null, servidas: null, lotes: null }] : [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
    }
    if (q.includes('SELECT tema_clave, firma_numerica')) return (opciones.firmasDelTema ?? []).map((f) => ({ tema_clave: 'limite de una funcion', firma_numerica: f }))
    if (q.includes('INSERT INTO banco_programa_preguntas')) {
      // valores: programaId, origen y después un arreglo por columna (unidad, tema, tema_nombre, tipo, pregunta, huella, firma, verificacion, modelo).
      insertadas.push(valores)
      const nuevas: { id: number }[] = []
      for (const huella of valores[7] as string[]) {
        if (huellas.has(huella)) continue
        huellas.add(huella)
        nuevas.push({ id: proximoId++ })
      }
      return nuevas
    }
    return []
  })
  return { insertadas }
}

const pregunta = (question: string, extra: Record<string, unknown> = {}) => ({
  type: 'multiple_choice',
  question,
  options: ['a1', 'b2', 'c3', 'd4'],
  correctAnswer: 1,
  explanation: 'porque sí',
  ...extra,
})
const paraSumar = (p: Record<string, unknown>, extra: Partial<PreguntaParaSumar> = {}): PreguntaParaSumar => ({
  unidadNombre: 'Límites',
  temaNombre: 'Límite de una función',
  pregunta: p,
  verificacion: 'ok',
  modelo: 'modelo-de-prueba',
  ...extra,
})

beforeEach(() => {
  sqlMock.mockReset()
  capturar.mockReset()
  olvidarLa080()
})

describe('tieneLa080: la válvula', () => {
  it('es true si están las tres tablas y lo recuerda', async () => {
    baseSimulada()
    expect(await tieneLa080()).toBe(true)
    expect(await tieneLa080()).toBe(true)
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })
  it('es false sin las tablas, y no insiste durante un rato', async () => {
    baseSimulada({ con080: false })
    expect(await tieneLa080(1000)).toBe(false)
    expect(await tieneLa080(2000)).toBe(false)
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })
  it('es false (sin lanzar) si la base falla', async () => {
    sqlMock.mockRejectedValue(new Error('red'))
    expect(await tieneLa080()).toBe(false)
  })
})

describe('sin la 080 (esFaltaDeMigracion simulado) todo devuelve vacío o false, sin lanzar', () => {
  const faltaLaTabla = () => Object.assign(new Error('relation does not exist'), { code: '42P01' })

  it('con la válvula en «no», no se consulta ninguna tabla del banco', async () => {
    baseSimulada({ con080: false })
    expect(await stockDelPrograma(1)).toEqual([])
    expect(await preguntasDelTema(1, 'x')).toEqual([])
    expect(await servidasDe('u1', 1)).toEqual([])
    expect(await marcarServidas('u1', [1, 2])).toBe(0)
    expect(await sumarAlBanco(1, [paraSumar(pregunta('¿Cuánto es 2 + 2?'))], 'lote')).toMatchObject({ nuevas: 0 })
    expect(await retirar(1, 'mala')).toBe(false)
    const tocadas = sqlMock.mock.calls.map(texto).filter((q) => q.includes('banco_programa') && !q.includes('to_regclass'))
    expect(tocadas).toEqual([])
  })

  it('con la válvula en «sí» pero la tabla ausente (42P01) en la lectura, también vacío y sin avisar', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      if (partes.join('?').includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      throw faltaLaTabla()
    })
    expect(await stockDelPrograma(1)).toEqual([])
    expect(await preguntasDelTema(1, 'x')).toEqual([])
    expect(await servidasDe('u1', 1)).toEqual([])
    expect(await marcarServidas('u1', [1])).toBe(0)
    expect(await sumarAlBanco(1, [paraSumar(pregunta('¿Cuánto es 2 + 2?'))], 'lote')).toMatchObject({ nuevas: 0 })
    expect(await retirar(1, 'mala')).toBe(false)
    expect(capturar).not.toHaveBeenCalled()
  })

  it('un error de la base que no es de migración se avisa y también devuelve vacío', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      if (partes.join('?').includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      throw new Error('se cortó la conexión')
    })
    expect(await stockDelPrograma(1)).toEqual([])
    expect(capturar).toHaveBeenCalledTimes(1)
  })
})

describe('sumarAlBanco', () => {
  it('la misma pregunta dos veces deja una sola fila', async () => {
    baseSimulada()
    const p = paraSumar(pregunta('¿Cuál es la capital de Francia?'))
    const r = await sumarAlBanco(7, [p, p], 'lote')
    expect(r).toMatchObject({ nuevas: 1, repetidas: 1, parecidas: 0 })
    expect(sqlMock.mock.calls.map(texto).filter((q) => q.includes('INSERT INTO banco_programa_preguntas'))).toHaveLength(1)
    const otra = await sumarAlBanco(7, [p], 'reposicion')
    expect(otra).toMatchObject({ nuevas: 0, repetidas: 1 })
  })

  it('guarda el tema por nombre normalizado y no por id', async () => {
    const { insertadas } = baseSimulada()
    await sumarAlBanco(7, [paraSumar(pregunta('¿Qué es un límite?'), { temaNombre: 'Límite de una función ' })], 'pase')
    expect(insertadas).toHaveLength(1)
    expect(insertadas[0][0]).toBe(7)
    expect(insertadas[0][1]).toBe('pase')
    expect(insertadas[0][2]).toEqual(['limites'])
    expect(insertadas[0][3]).toEqual(['limite de una funcion'])
    expect(insertadas[0][4]).toEqual(['Límite de una función '])
  })

  it('una con la misma firma numérica en el mismo tema no entra', async () => {
    baseSimulada()
    const a = paraSumar(pregunta('Si calculamos el cuadrado de 7, es decir 7², ¿qué número obtenemos?'))
    const b = paraSumar(pregunta('¿Cuál es el resultado de 7²?'))
    const r = await sumarAlBanco(7, [a, b], 'lote')
    expect(r).toMatchObject({ nuevas: 1, parecidas: 1 })
  })

  it('una cuya firma ya estaba en el banco del tema tampoco entra', async () => {
    // la firma que calcula `numericSignature` para el tema `limite de una funcion`
    const { numericSignature } = await import('./question-dedup')
    const firma = numericSignature({ question: '¿Cuál es el resultado de 7²?', topic: 'limite de una funcion' }) as string
    baseSimulada({ firmasDelTema: [firma] })
    const r = await sumarAlBanco(7, [paraSumar(pregunta('¿Cuál es el resultado de 7²?'))], 'lote')
    expect(r).toMatchObject({ nuevas: 0, parecidas: 1 })
  })

  it('la misma firma en OTRO tema sí entra', async () => {
    baseSimulada()
    const q = '¿Cuál es el resultado de 7²?'
    const r = await sumarAlBanco(7, [paraSumar(pregunta(q)), paraSumar(pregunta(q + ' '), { temaNombre: 'Continuidad' })], 'lote')
    expect(r.nuevas + r.repetidas).toBe(2)
    expect(r.parecidas).toBe(0)
  })

  it('una con «subrayada» en la consigna no entra', async () => {
    const { insertadas } = baseSimulada()
    const r = await sumarAlBanco(7, [paraSumar(pregunta('¿Cuál es la palabra subrayada en la oración?'))], 'lote')
    expect(r.nuevas).toBe(0)
    expect(r.noAptas.formato).toBe(1)
    expect(insertadas).toHaveLength(0)
  })

  it('una con aviso de clave no entra', async () => {
    const { insertadas } = baseSimulada()
    const r = await sumarAlBanco(7, [paraSumar(pregunta('¿Cuál es la capital de Italia?', { correctAnswer: 42 }))], 'lote')
    expect(r.nuevas).toBe(0)
    expect(r.noAptas.clave).toBe(1)
    expect(insertadas).toHaveLength(0)
  })

  it('nunca entra una sin verificar ni una sin tema', async () => {
    const { insertadas } = baseSimulada()
    const r = await sumarAlBanco(
      7,
      [
        paraSumar(pregunta('¿Cuál es la capital de Perú?'), { verificacion: 'sin_verificar' as never }),
        paraSumar(pregunta('¿Cuál es la capital de Chile?'), { temaNombre: '  ' }),
      ],
      'lote',
    )
    expect(r.nuevas).toBe(0)
    expect(r.noAptas['sin-verificar']).toBe(1)
    expect(r.noAptas['sin-tema']).toBe(1)
    expect(insertadas).toHaveLength(0)
  })
})

describe('lecturas', () => {
  it('preguntasDelTema vuelve a pasar aptaParaElBanco: una que dejó de ser apta no sale', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      if (partes.join('?').includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      const fila = (id: number, pregunta: unknown) => ({ id, tema_clave: 't', tema_nombre: 'T', tipo: 'multiple_choice', pregunta, huella: `h${id}`, firma_numerica: null, verificacion: 'ok' })
      return [fila(1, pregunta('¿Cuál es la capital de Bolivia?')), fila(2, pregunta('¿Cuál es la palabra subrayada?'))]
    })
    const r = await preguntasDelTema(1, 't')
    expect(r.map((x) => x.id)).toEqual([1])
  })

  it('stockDelPrograma y servidasDe devuelven números', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      if (q.includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      if (q.includes('GROUP BY')) return [{ tema_clave: 't', tema_nombre: 'T', unidad_clave: 'u', activas: '3' }]
      return [{ pregunta_id: '4' }]
    })
    expect(await stockDelPrograma(1)).toEqual([{ temaClave: 't', temaNombre: 'T', unidadClave: 'u', activas: 3 }])
    expect(await servidasDe('u1', 1)).toEqual([4])
  })

  it('L31-d: stockDelPrograma no cuenta las activas que ya no son aptas, y mantiene el orden y la forma', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      if (partes.join('?').includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
      return [
        { tema_clave: 'b', tema_nombre: 'B', unidad_clave: 'u1', activas: '2', preguntas: [pregunta('¿Cuál es la capital de Bolivia?'), pregunta('¿Cuál es la palabra subrayada?')] },
        { tema_clave: 'a', tema_nombre: 'A', unidad_clave: 'u2', activas: '1', preguntas: [pregunta('¿Cuál es la palabra subrayada?')] },
      ]
    })
    expect(await stockDelPrograma(1)).toEqual([
      { temaClave: 'b', temaNombre: 'B', unidadClave: 'u1', activas: 1 },
      { temaClave: 'a', temaNombre: 'A', unidadClave: 'u2', activas: 0 },
    ])
    const q = sqlMock.mock.calls.map(texto).find((t) => t.includes('GROUP BY tema_clave')) as string
    expect(q).toMatch(/jsonb_agg\(pregunta\) AS preguntas/)
    expect(q).toMatch(/estado = 'activa'/)
    expect(q).toMatch(/ORDER BY MIN\(unidad_clave\), tema_clave/)
  })

  it('marcarServidas ignora ids inválidos y es idempotente (ON CONFLICT DO NOTHING)', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => (partes.join('?').includes('to_regclass') ? [{ preguntas: 'a', servidas: 'b', lotes: 'c' }] : [{ pregunta_id: 2 }]))
    expect(await marcarServidas('u1', [])).toBe(0)
    expect(await marcarServidas('u1', [0, -1, 1.5])).toBe(0)
    expect(await marcarServidas('u1', [2, 2])).toBe(1)
    const insert = sqlMock.mock.calls.map(texto).find((q) => q.includes('INSERT INTO banco_programa_servidas')) as string
    expect(insert).toMatch(/ON CONFLICT \(user_id, pregunta_id\) DO NOTHING/)
  })

  it('retirar marca la pregunta como retirada con su motivo', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => (partes.join('?').includes('to_regclass') ? [{ preguntas: 'a', servidas: 'b', lotes: 'c' }] : [{ id: 5 }]))
    expect(await retirar(5, 'clave dudosa')).toBe(true)
    const q = sqlMock.mock.calls.map(texto).find((t) => t.includes('UPDATE banco_programa_preguntas')) as string
    expect(q).toMatch(/estado = 'retirada'/)
  })
})

describe('preguntasRetiradasDelPrograma: el motivo (L39-b · C527)', () => {
  const fila = (id: number, retirada_motivo: string | null) => ({ id, tema_clave: 'tema a', tipo: 'true_false', pregunta: { question: '¿Par?' }, huella: 'h', retirada_motivo })
  it('lo trae legible, vacío si no está anotado, y la consulta tiene tope', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) =>
      partes.join('?').includes('to_regclass')
        ? [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
        : [fila(1, 'Retirada por el admin: Está repetida'), fila(2, null), fila(3, 'Retirada por el admin desde la pantalla del programa'), fila(4, 'texto viejo')],
    )
    expect((await preguntasRetiradasDelPrograma(7)).map((p) => p.motivo)).toEqual(['Está repetida', '', '', 'texto viejo'])
    const q = sqlMock.mock.calls.map(texto).find((t) => t.includes("estado = 'retirada'")) as string
    expect(q).toContain('retirada_motivo')
    expect(q).toMatch(/\bLIMIT\b/)
  })
})

describe('ultimosLotesDelPrograma (L9-1)', () => {
  const fila = (extra: Record<string, unknown>) => ({ unidad_clave: 'limites', estado: 'terminado', preguntas_nuevas: 4, empezado_el: new Date('2026-12-26T17:00:00Z'), terminado_el: null, vigente: false, gastado: 0.31, ...extra })
  const conFilas = (filas: unknown[]) =>
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => (partes.join('?').includes('to_regclass') ? [{ preguntas: 'a', servidas: 'b', lotes: 'c' }] : filas))

  it('un «corriendo» vigente sigue así; uno viejo se lee como «fallido», con su gasto cruzado', async () => {
    conFilas([fila({ estado: 'corriendo', vigente: true }), fila({ unidad_clave: 'derivadas', estado: 'corriendo', gastado: 0.07 })])
    const lotes = await ultimosLotesDelPrograma(7)
    expect(lotes.map((l) => l.estado)).toEqual(['corriendo', 'fallido'])
    expect(lotes[1]).toMatchObject({ unidadClave: 'derivadas', gastadoUsd: 0.07, preguntasNuevas: 4, empezadoEl: '2026-12-26T17:00:00.000Z', terminadoEl: null })
  })

  it('es un SELECT que cruza ai_usage_log por pedido_por, sin nombres ni mails, y pedido_por no sale', async () => {
    conFilas([fila({})])
    const [lote] = await ultimosLotesDelPrograma(7)
    const q = texto(sqlMock.mock.calls[1])
    expect(q.trim()).toMatch(/^SELECT/)
    expect(q).toMatch(/ai_usage_log/)
    expect(q).toMatch(/a\.user_id = u\.pedido_por/)
    expect(q).toMatch(/'banco_programa'/)
    expect(q).not.toMatch(/email|\bname\b|JOIN users|UPDATE|INSERT/i)
    expect(Object.keys(lote)).not.toContain('pedidoPor')
  })

  it('sin la 080 devuelve vacío', async () => {
    baseSimulada({ con080: false })
    expect(await ultimosLotesDelPrograma(7)).toEqual([])
  })
})

describe('costosDelBanco: solo las filas de los modelos del lote (L9-2)', () => {
  const modelos = { generacion: 'claude-haiku-5-5', verificador: 'claude-haiku-5-5' }
  const f = (endpoint: string, model: string, llamadas: number, mediana: number) => ({ endpoint, model, llamadas, mediana, p90: mediana * 2, total: 0 })

  it('con filas de dos modelos usa las del lote, aunque el otro tenga muchas más', async () => {
    consultaDeCostos.mockResolvedValue([
      f('autodidacta', 'modelo-viejo', 500, 0.9),
      f('verificar_pregunta', 'modelo-viejo', 4000, 0.8),
      f('autodidacta', 'claude-haiku-5-5', 2, 0.01),
      f('verificar_pregunta', 'claude-haiku-5-5', 16, 0.002),
    ])
    const c = await costosDelBanco(modelos)
    expect(c.generacion.mediana).toBe(0.01)
    expect(c.verificador.mediana).toBe(0.002)
    expect(c.verificacionesPorGeneracion).toBe(8)
    expect(c.sinMedir).toBeFalsy()
  })

  it('al cambiar solo el modelo de generación, las verificaciones por generación salen de todas las filas', async () => {
    consultaDeCostos.mockResolvedValue([
      f('autodidacta', 'modelo-viejo', 70, 0.9),
      f('quiz_generation', 'modelo-viejo', 40, 0.9),
      f('autodidacta', 'claude-haiku-5-5', 2, 0.01),
      f('verificar_pregunta', 'claude-haiku-5-5', 896, 0.002),
    ])
    const c = await costosDelBanco(modelos)
    expect(c.verificacionesPorGeneracion).toBe(8) // 896 / 112, no 896 / 2
    expect(c.generacion.mediana).toBe(0.01)
  })

  it('sin filas del modelo de generación o del verificador, va la tarifa «sin medir»', async () => {
    for (const filas of [
      [f('autodidacta', 'modelo-viejo', 500, 0.9), f('verificar_pregunta', 'claude-haiku-5-5', 10, 0.002)],
      [f('autodidacta', 'claude-haiku-5-5', 5, 0.01), f('verificar_pregunta', 'modelo-viejo', 900, 0.8)],
    ]) {
      consultaDeCostos.mockResolvedValue(filas)
      expect((await costosDelBanco(modelos)).sinMedir).toBe(true)
    }
  })
})

describe('la 080: el archivo SQL', () => {
  const crudo = readFileSync(join(process.cwd(), 'scripts', '080-banco-del-programa.sql'), 'utf8')
  const ejecutable = crudo.replace(/--.*$/gm, '')

  it('es idempotente: todo CREATE lleva IF NOT EXISTS y no hay DROP ni ALTER ... DROP', () => {
    const creates = [...ejecutable.matchAll(/CREATE\s+(?:UNIQUE\s+)?(TABLE|INDEX)\s+(IF NOT EXISTS)?/g)]
    expect(creates.length).toBeGreaterThanOrEqual(6)
    for (const c of creates) expect(c[2], `falta IF NOT EXISTS en ${c[0]}`).toBe('IF NOT EXISTS')
    expect(ejecutable).not.toMatch(/\bDROP\b/i)
    expect(ejecutable.replace(/ON DELETE (CASCADE|SET NULL)/gi, '')).not.toMatch(/\b(DELETE|UPDATE|TRUNCATE|RENAME)\b/i)
  })

  it('crea las tres tablas, la clave única por huella y el lote corriendo único', () => {
    for (const t of ['banco_programa_preguntas', 'banco_programa_servidas', 'banco_programa_lotes']) expect(ejecutable).toContain(`CREATE TABLE IF NOT EXISTS ${t}`)
    expect(ejecutable).toMatch(/UNIQUE \(programa_id, huella\)/)
    expect(ejecutable).toMatch(/PRIMARY KEY \(user_id, pregunta_id\)/)
    expect(ejecutable).toMatch(/uq_banco_programa_lote_corriendo ON banco_programa_lotes \(programa_id\) WHERE estado = 'corriendo'/)
    expect(ejecutable.match(/ON DELETE CASCADE/g)?.length).toBeGreaterThanOrEqual(4)
  })

  it('el runner usa resolveDbTarget, lee el archivo y registra la 080', () => {
    const runner = readFileSync(join(process.cwd(), 'scripts', 'run-migration-080.ts'), 'utf8')
    expect(runner).toContain('resolveDbTarget')
    expect(runner).toContain('080-banco-del-programa.sql')
    expect(runner).toContain("recordMigration(sql, '080')")
    expect(runner).not.toMatch(/process\.env\.DATABASE_URL/)
  })

  it('el servidor del banco solo importa de lib/banco-huella.ts (no toca lib/banco*.ts)', () => {
    for (const archivo of ['programas-compartidos-banco.ts', 'programas-compartidos-banco-server.ts']) {
      const fuente = readFileSync(join(process.cwd(), 'lib', archivo), 'utf8')
      const importados = [...fuente.matchAll(/from '@\/lib\/(banco[\w-]*)'/g)].map((m) => m[1])
      expect(importados.filter((m) => m !== 'banco-huella')).toEqual([])
    }
  })
})

describe('L12.1 · calibracionDelBanco', () => {
  const MODELO = 'modelo-actual'
  function conLotes(filas: { programa_id: number; gastado: number; preguntas_nuevas: number }[], con080 = true) {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) =>
      partes.join('?').includes('to_regclass') ? [con080 ? { preguntas: 'a', servidas: 'b', lotes: 'c' } : { preguntas: null, servidas: null, lotes: null }] : filas,
    )
  }
  const consulta = () => sqlMock.mock.calls.find((c) => texto(c).includes('FROM banco_programa_lotes'))!
  beforeEach(() => {
    sqlMock.mockReset()
    olvidarLa080()
  })

  it('solo lotes cerrados (ni corriendo ni fallido), del modelo actual, primero los del programa y con ventana', async () => {
    conLotes([])
    expect(await calibracionDelBanco(7, MODELO)).toBeNull()
    const q = texto(consulta())
    expect(q).toContain("l.estado IN ('terminado', 'cortado')")
    expect(q).not.toMatch(/'corriendo'|'fallido'/)
    expect(q).toMatch(/EXISTS \([\s\S]*p\.modelo = \?[\s\S]*NOT EXISTS \([\s\S]*p\.modelo <> \?/)
    expect(q).toMatch(/ORDER BY \(l\.programa_id = \?\) DESC, l\.empezado_el DESC\s+LIMIT \?/)
    expect(consulta().slice(1)).toEqual([10, MODELO, MODELO, 7, 20])
  })

  it('con lotes del programa usa esos; sin ellos, los de todos', async () => {
    const filas = [
      { programa_id: 7, gastado: 0.5, preguntas_nuevas: 100 },
      { programa_id: 8, gastado: 2, preguntas_nuevas: 100 },
    ]
    conLotes(filas)
    expect((await calibracionDelBanco(7, MODELO))?.porPregunta.mediana).toBeCloseTo(0.005, 8)
    expect((await calibracionDelBanco(9, MODELO))?.porPregunta.mediana).toBeCloseTo(0.0125, 8)
  })

  it('sin la 080 es null y no lee lotes', async () => {
    conLotes([{ programa_id: 7, gastado: 0.5, preguntas_nuevas: 100 }], false)
    expect(await calibracionDelBanco(7, MODELO)).toBeNull()
    expect(consulta()).toBeUndefined()
  })

  it('costosDelBanco con programa: sin lotes del modelo queda «sin medir»; con lotes, calibrado', async () => {
    consultaDeCostos.mockResolvedValue([])
    const modelos = { generacion: MODELO, verificador: MODELO }
    conLotes([])
    const sin = await costosDelBanco(modelos, 7)
    expect(sin.sinMedir).toBe(true)
    expect(sin.calibracion).toBeUndefined()
    conLotes([{ programa_id: 7, gastado: 0.5, preguntas_nuevas: 100 }])
    expect((await costosDelBanco(modelos, 7)).calibracion?.porPregunta.mediana).toBeCloseTo(0.005, 8)
  })
})
