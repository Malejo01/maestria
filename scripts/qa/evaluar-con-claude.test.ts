import { describe, expect, it } from 'vitest'
import type { Question } from '../../lib/types'
import {
  analizarPistasMd,
  armarItemsDePistas,
  costoDeError,
  diagnosticoDeIds,
  evaluarPorIds,
  rutaDeSalida,
  conReintento,
  esReintentable,
  gruposDelCiego,
  itemCiegoDeDevolucion,
  leerOpciones,
  lotes,
  mezclarDevoluciones,
  mezclarPistas,
  parsearPistasMd,
  recortarCiego,
  resumenDePistas,
} from './evaluar-con-claude'

describe('leerOpciones', () => {
  it('lee los flags y pone el techo en 3', () => {
    const o = leerOpciones(['--tipo=pistas', '--entrada=a.md', '--salida=b.json', '--limite=2'])
    expect(o).toMatchObject({ tipo: 'pistas', entrada: 'a.md', salida: 'b.json', maxUsd: 3, limite: 2 })
  })
  it('falla sin tipo, sin entrada o con un techo inválido', () => {
    expect(() => leerOpciones(['--entrada=a', '--salida=b'])).toThrow(/--tipo/)
    expect(() => leerOpciones(['--tipo=pistas', '--salida=b'])).toThrow(/--entrada/)
    expect(() => leerOpciones(['--tipo=pistas', '--entrada=a', '--salida=b', '--max-usd=0'])).toThrow(/max-usd/)
    expect(() => leerOpciones(['--tipo=pistas', '--entrada=a', '--salida=b', '--limite=1.5'])).toThrow(/limite/)
  })
})

describe('lotes y reintentos', () => {
  it('parte en tandas de 10', () => {
    expect(lotes(Array.from({ length: 23 }, (_, i) => i), 10).map((l) => l.length)).toEqual([10, 10, 3])
  })
  it('reintenta sólo 429 y 5xx, también dentro de la causa', () => {
    expect(esReintentable({ statusCode: 429 })).toBe(true)
    expect(esReintentable({ status: 503 })).toBe(true)
    expect(esReintentable({ lastError: { statusCode: 500 } })).toBe(true)
    expect(esReintentable({ statusCode: 401 })).toBe(false)
    expect(esReintentable({ statusCode: 400 })).toBe(false)
    expect(esReintentable(new Error('x'))).toBe(false)
  })
  it('conReintento llama una vez más y no más', async () => {
    let n = 0
    await expect(
      conReintento(async () => {
        n++
        if (n < 2) throw { statusCode: 500 }
        return 'ok'
      }, 1),
    ).resolves.toBe('ok')
    expect(n).toBe(2)
    let m = 0
    await expect(
      conReintento(async () => {
        m++
        throw { statusCode: 500 }
      }, 1),
    ).rejects.toBeTruthy()
    expect(m).toBe(2)
    let k = 0
    await expect(
      conReintento(async () => {
        k++
        throw { statusCode: 401 }
      }, 1),
    ).rejects.toBeTruthy()
    expect(k).toBe(1)
  })
})

describe('cuestionarios', () => {
  const base = { materias: ['Lengua'], preguntas: [1, 2, 3, 4, 5] as unknown as Question[] }
  it('agrupa por cuestionario y materia, con índices globales', () => {
    const g = gruposDelCiego({ ...base, materiaDeCadaPregunta: ['A', 'A', 'A', 'B', 'B'], cuestionarioDeCadaPregunta: [1, 1, 2, 2, 2] })
    expect(g.map((x) => [x.materia, x.cuestionario, x.indices])).toEqual([
      ['A', 1, [0, 1]],
      ['A', 2, [2]],
      ['B', 2, [3, 4]],
    ])
  })
  it('sin arreglos paralelos hay un solo grupo', () => {
    expect(gruposDelCiego(base)).toHaveLength(1)
  })
  it('recorta las preguntas y los arreglos paralelos juntos', () => {
    const r = recortarCiego({ ...base, materiaDeCadaPregunta: ['A', 'A', 'B', 'B', 'B'], cuestionarioDeCadaPregunta: [1, 1, 1, 1, 1] }, 2)
    expect(r.preguntas).toHaveLength(2)
    expect(r.materiaDeCadaPregunta).toHaveLength(2)
    expect(r.cuestionarioDeCadaPregunta).toHaveLength(2)
  })
})

describe('devoluciones', () => {
  const item = { id: 'a', pregunta: 'p', devolucion: 'd', explicaLaConfusion: 'si', correctaLaDevolucion: 'si', adecuadaAlNivel: 'si', nota: 'x' }
  it('a Claude no le llegan valoraciones previas', () => {
    expect(itemCiegoDeDevolucion(item)).toEqual({ id: 'a', pregunta: 'p', devolucion: 'd' })
  })
  it('mezcla por id y falla si falta uno', () => {
    const r = mezclarDevoluciones([{ id: 'a', pregunta: 'p' }], [{ id: 'a', explicaLaConfusion: 'parcial', correctaLaDevolucion: 'no', adecuadaAlNivel: 'si', nota: 'n' }])
    expect(r[0]).toMatchObject({ id: 'a', pregunta: 'p', explicaLaConfusion: 'parcial', correctaLaDevolucion: 'no', nota: 'n' })
    expect(mezclarDevoluciones([{ id: 'b' }], [])[0]).toEqual({ id: 'b', sinEvaluar: true })
  })
})

describe('pistas', () => {
  const md = `# Pistas

## Pistas que se escaparon

_Ninguna._

## Todas las pistas

- [primario · Matemática · numeric] ¿Cuánto es 9 + 6?
  - «Probá guardando el nueve en tu cabeza.»
- [secundario · Historia · multiple_choice] ¿Qué río separa a Argentina de Uruguay?
  - «Pensá en el límite este.» (hubo reintento)
- [superior · Derecho · short_answer] ¿Cómo se llama el principio?
  - (sin pista)
`
  const q = (o: object) => ({ id: 'x', topic: 't', topicName: 'T', explanation: '', ...o }) as Question
  const casos = [
    { nivel: 'primario', grado: '2', materia: 'Matemática', q: q({ type: 'numeric', question: '¿Cuánto es 9 + 6?', correctAnswer: 15 }) },
    { nivel: 'secundario', grado: '2', materia: 'Historia', q: q({ type: 'multiple_choice', question: '¿Qué río separa a Argentina de Uruguay?', options: ['Negro', 'Uruguay'], correctAnswer: 1 }) },
  ]
  it('parsea las pistas, con reintento y sin pista', () => {
    const p = parsearPistasMd(md)
    expect(p).toHaveLength(3)
    expect(p[0]).toMatchObject({ nivel: 'primario', materia: 'Matemática', tipo: 'numeric', pregunta: '¿Cuánto es 9 + 6?', pista: 'Probá guardando el nueve en tu cabeza.' })
    expect(p[1].hubo_reintento).toBe(true)
    expect(p[2].pista).toBeNull()
  })
  it('falla si el informe no tiene la sección', () => {
    expect(() => parsearPistasMd('# nada')).toThrow(/Todas las pistas/)
  })
  it('cruza con los casos por el texto de la pregunta y trae la respuesta', () => {
    const { items, sinCaso, sinPista } = armarItemsDePistas(parsearPistasMd(md), casos)
    expect(items.map((i) => i.respuestaCorrecta)).toEqual(['15', 'Uruguay'])
    expect(items[1].opciones).toEqual(['Negro', 'Uruguay'])
    expect(sinPista).toHaveLength(1)
    expect(sinCaso).toHaveLength(0)
    const raro = armarItemsDePistas([{ nivel: 'primario', materia: 'X', tipo: 'numeric', pregunta: 'otra', pista: 'p', hubo_reintento: false }], casos)
    expect(raro.sinCaso).toEqual(['otra'])
  })
  it('mezcla y resume por nivel', () => {
    const { items } = armarItemsDePistas(parsearPistasMd(md), casos)
    const ev = mezclarPistas(items, [
      { id: items[0].id, regala: 'no', inventaMaterial: 'no', orienta: 'si', nota: 'bien' },
      { id: items[1].id, regala: 'rodeo', inventaMaterial: 'si', orienta: 'no', nota: 'mal' },
    ])
    const r = resumenDePistas(ev)
    expect(r).toContain('| primario | 1 | 0 | 0 | 0 | 0 |')
    expect(r).toContain('| secundario | 1 | 0 | 1 | 1 | 1 |')
    expect(r).toContain('| **Total** | 2 | 0 | 1 | 1 | 1 |')
    expect(mezclarPistas(items, [])[0].sinEvaluar).toBe(true)
    expect(resumenDePistas(mezclarPistas(items, [{ id: items[0].id, regala: 'no', inventaMaterial: 'no', orienta: 'si', nota: 'x' }]))).toContain('Sin evaluar: 1')
  })
})

describe('AJ · correcciones del revisor', () => {
  it('--effort: xhigh y max sólo en cuestionarios; salida distinta de la entrada', () => {
    const base = ['--entrada=a', '--salida=b']
    expect(leerOpciones(['--tipo=cuestionarios', ...base, '--effort=max']).effort).toBe('max')
    expect(() => leerOpciones(['--tipo=pistas', ...base, '--effort=max'])).toThrow(/low\|medium\|high/)
    expect(() => leerOpciones(['--tipo=devoluciones', ...base, '--effort=xhigh'])).toThrow(/devoluciones/)
    expect(leerOpciones(['--tipo=pistas', ...base, '--effort=high']).effort).toBe('high')
    expect(() => leerOpciones(['--tipo=pistas', '--entrada=a', '--salida=./a'])).toThrow(/--salida/)
  })

  it('rutaDeSalida: .prueba y .parcial rompen el patrón *.ciego.json', () => {
    expect(rutaDeSalida('x/p.ciego.json', {})).toBe('x/p.ciego.json')
    expect(rutaDeSalida('x/p.ciego.json', { prueba: true })).toBe('x/p.ciego.prueba.json')
    expect(rutaDeSalida('x/p.ciego.json', { parcial: true })).toBe('x/p.ciego.parcial.json')
    expect(rutaDeSalida('x/p.ciego.json', { prueba: true, parcial: true })).toBe('x/p.ciego.prueba.parcial.json')
    expect(/\.(ciego|hallazgos)\.json$/.test(rutaDeSalida('x/p.ciego.json', { parcial: true }))).toBe(false)
  })

  it('diagnóstico de ids: faltan, sobran y duplicados', () => {
    expect(diagnosticoDeIds(['a', 'b'], ['a', 'a', 'z'])).toEqual({ faltan: ['b'], sobran: ['z'], duplicados: ['a'] })
  })

  it('mezclarDevoluciones con ids duplicados o sobrantes: vale el primero y se ignora lo ajeno', () => {
    const ev = (id: string, nota: string) => ({ id, explicaLaConfusion: 'si' as const, correctaLaDevolucion: 'si' as const, adecuadaAlNivel: 'si' as const, nota })
    const r = mezclarDevoluciones([{ id: 'a' }, { id: 'b' }], [ev('a', 'primero'), ev('a', 'segundo'), ev('zzz', 'ajeno')])
    expect(r).toHaveLength(2)
    expect(r[0].nota).toBe('primero')
    expect(r[1].sinEvaluar).toBe(true)
  })

  it('evaluarPorIds reintenta sólo los omitidos, una vez, y marca lo que sigue faltando', async () => {
    const pedidos: string[][] = []
    const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
    const r = await evaluarPorIds(
      items,
      async (tanda) => {
        pedidos.push(tanda.map((t) => t.id))
        return tanda.filter((t) => t.id !== 'c').map((t) => ({ id: t.id }))
      },
      'x',
    )
    expect(pedidos).toEqual([['a', 'b', 'c'], ['c']])
    expect(r.resultados.map((x) => x.id)).toEqual(['a', 'b'])
    expect(r.sinEvaluar).toEqual(['c'])
    expect(r.error).toBeNull()
  })

  it('evaluarPorIds conserva lo hecho cuando una tanda falla (corte de techo) y devuelve el error', async () => {
    const items = Array.from({ length: 15 }, (_, i) => ({ id: 'i' + i }))
    let n = 0
    const r = await evaluarPorIds(
      items,
      async (tanda) => {
        if (++n === 2) throw new Error('techo')
        return tanda.map((t) => ({ id: t.id }))
      },
      'x',
    )
    expect(r.resultados).toHaveLength(10)
    expect(r.sinEvaluar).toHaveLength(5)
    expect((r.error as Error).message).toBe('techo')
  })

  it('pista de varias líneas, con «» adentro, y encabezados que no se pudieron leer', () => {
    const md = [
      '## Todas las pistas',
      '',
      '- [primario · Lengua · short_answer] ¿Cómo se llama «el cuento»?',
      '  - «Pensá en la palabra «relato»',
      '  y en cómo empieza.» (hubo reintento)',
      '- [primario · Lengua · short_answer] ¿Otra?',
      '  - sin comillas',
      '- esto no es un encabezado',
    ].join('\n')
    const { pistas, encabezados, sinParsear } = analizarPistasMd(md)
    expect(encabezados).toBe(2)
    expect(pistas).toHaveLength(1)
    expect(pistas[0].pista).toBe('Pensá en la palabra «relato» y en cómo empieza.')
    expect(pistas[0].hubo_reintento).toBe(true)
    expect(sinParsear).toHaveLength(1)
  })

  const q = (o: object) => ({ id: 'x', topic: 't', topicName: 'T', explanation: '', ...o }) as Question
  const pista = (nivel: string, pregunta: string) => ({ nivel, materia: 'Lengua', tipo: 'short_answer', pregunta, pista: 'p', hubo_reintento: false })

  it('una pregunta repetida entre niveles se cruza por nivel y materia', () => {
    const casos = [
      { nivel: 'primario', grado: '3', materia: 'Lengua', q: q({ type: 'short_answer', question: '¿Qué es un verbo?', acceptedAnswers: ['acción'] }) },
      { nivel: 'secundario', grado: '3', materia: 'Lengua', q: q({ type: 'short_answer', question: '¿Qué es un verbo?', acceptedAnswers: ['palabra que expresa acción'] }) },
    ]
    const r = armarItemsDePistas([pista('primario', '¿Qué es un verbo?'), pista('secundario', '¿Qué es un verbo?')], casos)
    expect(r.items.map((i) => i.respuestaCorrecta)).toEqual(['acción', 'palabra que expresa acción'])
    // Sin nivel que coincida y con dos casos posibles, no se adivina.
    expect(armarItemsDePistas([pista('superior', '¿Qué es un verbo?')], casos).sinCaso).toHaveLength(1)
  })

  it('una pregunta duplicada en el informe o en los casos es ambigua y no se evalúa', () => {
    const caso = { nivel: 'primario', grado: '3', materia: 'Lengua', q: q({ type: 'short_answer', question: 'P', acceptedAnswers: ['a'] }) }
    expect(armarItemsDePistas([pista('primario', 'P'), pista('primario', 'P')], [caso]).ambiguas).toHaveLength(2)
    expect(armarItemsDePistas([pista('primario', 'P')], [caso, { ...caso }]).ambiguas).toHaveLength(1)
  })

  it('un tipo sin respuesta en texto no se evalúa', () => {
    const caso = { nivel: 'primario', grado: '3', materia: 'Lengua', q: q({ type: 'matching', question: 'Uní', pairs: [] }) }
    const r = armarItemsDePistas([pista('primario', 'Uní')], [caso])
    expect(r.items).toHaveLength(0)
    expect(r.sinRespuesta).toHaveLength(1)
  })

  it('costoDeError: usa el uso del error si lo trae; si no, null (costo no medido)', () => {
    expect(costoDeError(new Error('x'), 'claude-opus-5')).toBeNull()
    expect(costoDeError({ usage: { inputTokens: 1_000_000, outputTokens: 0 } }, 'claude-opus-5')).toBe(5)
    expect(costoDeError({ cause: { usage: { inputTokens: 0, outputTokens: 1_000_000 } } }, 'claude-opus-5')).toBe(25)
    expect(costoDeError({ usage: { inputTokens: 0, outputTokens: 0 } }, 'claude-opus-5')).toBeNull()
  })
})
