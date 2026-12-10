import { describe, expect, it } from 'vitest'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  armarInforme,
  casosFicticios,
  casosReales,
  clasificarError,
  compararConReferencia,
  filasDeTabla,
  lectorHeuristico,
  medirCaso,
  normalizar,
  parecido,
  pareceBibliografia,
  percentil,
  resumen,
  temaEncontrado,
  type Lector,
  type Referencia,
} from './medir-lectura-programas'
import { extraerTextoDePrograma } from '../../lib/lectura-programa-server'

const REF: Referencia = {
  formato: 'pdf',
  materia: 'Matemática y su didáctica',
  unidades: [
    { nombre: 'Unidad I – Números y operaciones', temas: ['Los sistemas de numeración', 'Divisibilidad en los naturales', 'Criterios de divisibilidad'] },
    { nombre: 'Unidad II – Geometría y Medida', temas: ['Perímetro y área', 'Cuerpos geométricos'] },
  ],
}

describe('medir-lectura-programas · normalización y coincidencia', () => {
  it('ignora mayúsculas, tildes, puntuación y la numeración de la unidad', () => {
    expect(normalizar('UNIDAD III: Números Racionales')).toBe('numeros racionales')
    expect(normalizar('1.2. Formas proposicionales.')).toBe('formas proposicionales')
    expect(normalizar('Unidad Nº 4 – Álgebra')).toBe('algebra')
  })
  it('un tema leído con otra numeración o en plural sigue siendo el mismo', () => {
    expect(temaEncontrado('Los sistemas de numeración', ['2.1 Sistema de numeración decimal'])).toBe(true)
    expect(temaEncontrado('Perímetro y área', ['Perímetros y áreas de figuras planas'])).toBe(true)
    expect(temaEncontrado('Teorema de Bayes', ['Probabilidad condicionada'])).toBe(false)
  })
  it('un tema de una sola palabra clave exige coincidir entera', () => {
    expect(temaEncontrado('Volumen', ['Volumen de cuerpos'])).toBe(true)
    expect(temaEncontrado('Volumen', ['Superficie de cuerpos'])).toBe(false)
  })
  it('parecido: 0 con nada en común, 1 con el más corto contenido en el otro', () => {
    expect(parecido('Funciones continuas', 'Límites')).toBe(0)
    expect(parecido('Funciones continuas', 'Funciones continuas y discontinuas')).toBe(1)
  })
})

describe('medir-lectura-programas · compararConReferencia', () => {
  it('lectura perfecta: 100 % y la materia coincide', () => {
    const leidas = REF.unidades.map((u) => ({ name: u.nombre, topics: u.temas.map((t) => ({ name: t })) }))
    const c = compararConReferencia(REF, leidas, 'Matemática y su Didáctica')
    expect(c.pctUnidades).toBe(100)
    expect(c.pctTemas).toBe(100)
    expect(c.materiaOk).toBe(true)
  })
  it('faltan temas y una unidad: se cuentan', () => {
    const leidas = [{ name: 'Números y operaciones', topics: [{ name: 'Sistemas de numeración' }, { name: 'Criterios de divisibilidad' }] }]
    const c = compararConReferencia(REF, leidas, null)
    expect(c.unidadesEncontradas).toBe(1)
    expect(c.pctUnidades).toBe(50)
    expect(c.temasEncontrados).toBe(2)
    expect(c.pctTemas).toBe(40)
    expect(c.materiaOk).toBe(false)
  })
  it('una unidad sin nombre parecido cuenta si trae la mitad de sus temas', () => {
    const leidas = [{ name: 'Contenidos', topics: [{ name: 'Perímetro y área' }, { name: 'Cuerpos geométricos' }] }]
    expect(compararConReferencia(REF, leidas, null).unidadesEncontradas).toBe(1)
  })
  it('sin materia de referencia no se mide el nombre', () => {
    expect(compararConReferencia({ ...REF, materia: null }, [], 'X').materiaOk).toBeNull()
  })
})

describe('medir-lectura-programas · tipos de error', () => {
  const base = { sinTexto: false, metodo: 'ai' as const, temasLeidos: [] as string[], filasDeTabla: 0 }
  const comp = (o: Partial<ReturnType<typeof compararConReferencia>>) => ({
    unidadesReferencia: 5, unidadesLeidas: 5, unidadesEncontradas: 5, temasReferencia: 40, temasLeidos: 40, temasEncontrados: 40, temasDeMas: 0, pctPrecision: 100, pctUnidades: 100, pctTemas: 100, materiaOk: true, ...o,
  })
  it('ok cuando se cumplen las dos metas', () => {
    expect(clasificarError({ ...base, comparacion: comp({}) })).toBe('ok')
  })
  it('escaneado: sin texto', () => {
    expect(clasificarError({ ...base, sinTexto: true, comparacion: null })).toBe('escaneado')
  })
  it('bibliografía mezclada: un tema que es una cita', () => {
    expect(clasificarError({ ...base, temasLeidos: ['Godino, J. (2002). Matemática y su didáctica. Reprodigital'], comparacion: comp({ pctTemas: 70 }) })).toBe('bibliografia_mezclada')
    expect(pareceBibliografia('Divisibilidad en los naturales')).toBe(false)
  })
  it('metas cumplidas pero con citas colgadas como temas: bibliografía mezclada, no ok', () => {
    expect(clasificarError({ ...base, temasLeidos: ['Itzcovich, H. (2008). La matemática escolar. Aique'], comparacion: comp({}) })).toBe('bibliografia_mezclada')
  })
  it('metas cumplidas pero con poca precisión (fundamentación y evaluación como temas): texto de más', () => {
    expect(clasificarError({ ...base, comparacion: comp({ pctPrecision: 40, temasDeMas: 60, temasLeidos: 100 }) })).toBe('texto_de_mas')
  })
  it('unidades partidas y juntas', () => {
    expect(clasificarError({ ...base, comparacion: comp({ pctUnidades: 80, unidadesLeidas: 9 }) })).toBe('unidades_partidas')
    expect(clasificarError({ ...base, comparacion: comp({ pctUnidades: 60, unidadesLeidas: 3 }) })).toBe('unidades_juntas')
  })
  it('tabla: texto con filas de tabla y temas que faltan', () => {
    expect(filasDeTabla('1 | Lógica | Álgebra\n2 | Conjuntos | Datos\nuna línea')).toBe(2)
    expect(clasificarError({ ...base, filasDeTabla: 8, comparacion: comp({ pctTemas: 70 }) })).toBe('tabla')
  })
  it('temas agrupados o perdidos', () => {
    expect(clasificarError({ ...base, comparacion: comp({ pctTemas: 60, temasLeidos: 20 }) })).toBe('temas_agrupados')
    expect(clasificarError({ ...base, comparacion: comp({ pctTemas: 80 }) })).toBe('temas_perdidos')
  })
  it('el respaldo heurístico no cuenta como lectura del modelo', () => {
    expect(clasificarError({ ...base, metodo: 'heuristic', comparacion: comp({}) })).toBe('respaldo_sin_ia')
  })
  it('un acta que no es un programa se marca aparte', () => {
    expect(clasificarError({ ...base, noEsPrograma: true, comparacion: comp({ pctTemas: 0 }) })).toBe('no_es_programa')
  })
  it('agrupación libre: solo se miden los temas', () => {
    expect(clasificarError({ ...base, agrupacionLibre: true, comparacion: comp({ pctUnidades: 0, unidadesLeidas: 2 }) })).toBe('ok')
  })
})

describe('medir-lectura-programas · con los programas ficticios (sin IA)', () => {
  const extraer = async (b: Buffer, m: string) => (await extraerTextoDePrograma(b, m)).texto

  it('hay 3 programas ficticios y la referencia sale de su fuente', async () => {
    const casos = await casosFicticios('qa-fixtures/programas-terciario')
    expect(casos.length).toBeGreaterThanOrEqual(3)
    for (const c of casos) {
      expect(c.referencia.unidades.length).toBeGreaterThan(0)
      expect(c.referencia.unidades.every((u) => u.temas.length > 0)).toBe(true)
    }
  })

  it('un lector perfecto (la propia referencia) da 100 % en cada ficticio y en el informe', async () => {
    const casos = await casosFicticios('qa-fixtures/programas-terciario')
    const perfecto: Lector = {
      async deTexto() {
        throw new Error('se reemplaza abajo')
      },
    }
    const medidas = []
    for (const caso of casos) {
      const lector: Lector = {
        ...perfecto,
        async deTexto() {
          return { ok: true, metodo: 'ai', usd: 0, materia: caso.referencia.materia, units: caso.referencia.unidades.map((u) => ({ name: u.nombre, topics: u.temas.map((t) => ({ name: t })) })) }
        },
      }
      medidas.push(await medirCaso(caso, lector, extraer))
    }
    for (const m of medidas) {
      expect(m.comparacion?.pctUnidades).toBe(100)
      expect(m.comparacion?.pctTemas).toBe(100)
      expect(m.error).toBe('ok')
    }
    const r = resumen(medidas)
    expect(r.pctTemas).toBe(100)
    expect(r.materiasOk).toBe(r.materiasTotal)
    const md = armarInforme(medidas, { modelo: 'prueba', fuente: 'ficticios' })
    expect(md).toContain('| Unidades encontradas | 100,0 % |')
    expect(md).toContain('## Tipos de error')
  })

  it('el lector heurístico de la app corre sobre los ficticios y mide un número', async () => {
    const casos = await casosFicticios('qa-fixtures/programas-terciario')
    const m = await medirCaso(casos[0], lectorHeuristico(), extraer)
    expect(m.comparacion).not.toBeNull()
    expect(m.comparacion!.pctUnidades).toBeGreaterThanOrEqual(0)
    expect(m.comparacion!.unidadesLeidas).toBeGreaterThan(0)
    // Sin IA no hay lectura del modelo: nunca figura como ok.
    expect(m.error).toBe('respaldo_sin_ia')
  })
})

describe('medir-lectura-programas · carpeta real (sin tocar ninguna real)', () => {
  it('arma «programa NN» sin el nombre del archivo y omite el que no tiene referencia', () => {
    const dir = mkdtempSync(join(tmpdir(), 'bk1-'))
    try {
      mkdirSync(join(dir, '_referencia'))
      writeFileSync(join(dir, '01-un-nombre-de-instituto.pdf'), 'x')
      writeFileSync(join(dir, '02-otro-nombre.docx'), 'x')
      writeFileSync(join(dir, 'leeme.txt'), 'x')
      writeFileSync(join(dir, '_referencia', '01.json'), JSON.stringify(REF))
      const { casos, sinReferencia } = casosReales(dir)
      expect(casos.map((c) => c.etiqueta)).toEqual(['programa 01'])
      expect(sinReferencia).toEqual(['programa 02'])
      expect(JSON.stringify(casos.map((c) => c.etiqueta))).not.toContain('instituto')
      expect(casosReales(dir, ['02']).casos).toEqual([])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('medir-lectura-programas · percentil', () => {
  it('p50 y p90', () => {
    expect(percentil([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 50)).toBe(5)
    expect(percentil([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 90)).toBe(9)
    expect(percentil([], 90)).toBe(0)
  })
})
