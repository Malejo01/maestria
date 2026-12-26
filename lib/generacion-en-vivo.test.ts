import { describe, expect, it } from 'vitest'
import type { Question } from './types'
import { codificarEvento, type EventoDeGeneracion } from './stream-generacion'
import {
  ESTADO_INICIAL,
  cuerpoParaCompletar,
  eventosDeRespuestaJson,
  faltantes,
  huecosLibres,
  leerStream,
  reducir,
  repartirEnLotes,
  repartirTemas,
  totalPedido,
  type AccionEnVivo,
  type EstadoEnVivo,
} from './generacion-en-vivo'

const q = (texto: string) => ({ id: texto, type: 'multiple_choice', topic: 't', topicName: 'T', question: texto, explanation: 'x', options: ['a', 'b'], correctAnswer: 0 }) as unknown as Question
const ev = (evento: EventoDeGeneracion): AccionEnVivo => ({ tipo: 'evento', evento })
const correr = (acciones: AccionEnVivo[], desde: EstadoEnVivo = ESTADO_INICIAL) => acciones.reduce(reducir, desde)

describe('reducir los eventos del stream', () => {
  it('ordena por indice, no por llegada', () => {
    const e = correr([
      { tipo: 'empezar', total: 3 },
      ev({ tipo: 'inicio', total: 3 }),
      ev({ tipo: 'pregunta', id: 'b', indice: 2, pregunta: q('tercera') }),
      ev({ tipo: 'pregunta', id: 'a', indice: 0, pregunta: q('primera') }),
    ])
    expect(e.estado).toBe('generando')
    expect(e.preguntas.map((p) => p.id)).toEqual(['a', 'b'])
    expect(faltantes(e)).toBe(1)
  })

  it('fin lo deja listo aunque falten, y avisa sin repetir', () => {
    const e = correr([
      { tipo: 'empezar', total: 3 },
      ev({ tipo: 'aviso', mensaje: 'Un lote no salió' }),
      ev({ tipo: 'aviso', mensaje: 'Un lote no salió' }),
      ev({ tipo: 'fin', recibidas: 0, faltan: 3 }),
    ])
    expect(e.estado).toBe('listo')
    expect(e.avisos).toEqual(['Un lote no salió'])
  })

  it('un error conserva lo que llegó', () => {
    const e = correr([
      { tipo: 'empezar', total: 2 },
      ev({ tipo: 'pregunta', id: 'a', indice: 0, pregunta: q('una') }),
      ev({ tipo: 'error', mensaje: 'Se cayó', status: 502 }),
    ])
    expect(e.estado).toBe('error')
    expect(e.error).toBe('Se cayó')
    expect(e.preguntas).toHaveLength(1)
  })

  it('cortado: se queda con lo que llegó; sólo corta si estaba generando', () => {
    const generando = correr([{ tipo: 'empezar', total: 2 }, ev({ tipo: 'pregunta', id: 'a', indice: 0, pregunta: q('una') }), { tipo: 'cortado' }])
    expect(generando.estado).toBe('cortado')
    expect(generando.preguntas).toHaveLength(1)
    const listo = correr([{ tipo: 'empezar', total: 1 }, ev({ tipo: 'fin', recibidas: 1, faltan: 0 }), { tipo: 'cortado' }])
    expect(listo.estado).toBe('listo')
  })

  it('un 402 deja el cuerpo tal cual en bloqueo', () => {
    const cuerpo = { plan: { motivo: 'vencido' } }
    const e = correr([{ tipo: 'empezar', total: 5 }, { tipo: 'fallo', mensaje: 'Tu plan venció', bloqueo: cuerpo }])
    expect(e.estado).toBe('error')
    expect(e.bloqueo).toBe(cuerpo)
  })

  it('ignora una pregunta repetida (mismo id)', () => {
    const e = correr([
      { tipo: 'empezar', total: 2 },
      ev({ tipo: 'pregunta', id: 'a', indice: 0, pregunta: q('una') }),
      ev({ tipo: 'pregunta', id: 'a', indice: 0, pregunta: q('una') }),
    ])
    expect(e.preguntas).toHaveLength(1)
  })
})

describe('editar mientras llegan las demás', () => {
  const base = () =>
    correr([
      { tipo: 'empezar', total: 3 },
      ev({ tipo: 'pregunta', id: 'a', indice: 0, pregunta: q('una') }),
      ev({ tipo: 'pregunta', id: 'c', indice: 2, pregunta: q('tres') }),
    ])

  it('reemplazar no cambia id ni indice, y una que llega después no lo pisa', () => {
    let e = reducir(base(), { tipo: 'reemplazar', id: 'c', pregunta: q('tres editada') })
    e = reducir(e, ev({ tipo: 'pregunta', id: 'b', indice: 1, pregunta: q('dos') }))
    expect(e.preguntas.map((p) => [p.id, p.indice])).toEqual([['a', 0], ['b', 1], ['c', 2]])
    expect(e.preguntas[2].pregunta.question).toBe('tres editada')
  })

  it('AS0b: reemplazar (editar o rehacer) saca la marca «sin verificar»', () => {
    let e = reducir(reducir(base(), { tipo: 'empezar', total: 1 }), ev({ tipo: 'pregunta', id: 'z', indice: 0, pregunta: q('cero'), sinVerificar: true }))
    expect(e.preguntas.find((p) => p.id === 'z')?.sinVerificar).toBe(true)
    e = reducir(e, { tipo: 'reemplazar', id: 'z', pregunta: q('cero editada') })
    expect(e.preguntas.find((p) => p.id === 'z')?.sinVerificar).toBeUndefined()
  })

  it('LS3: reemplazar con sinVerificar deja la marca en la pregunta rehecha', () => {
    let e = reducir(base(), { tipo: 'reemplazar', id: 'a', pregunta: q('cero rehecha'), sinVerificar: true })
    expect(e.preguntas.find((p) => p.id === 'a')?.sinVerificar).toBe(true)
    e = reducir(e, { tipo: 'reemplazar', id: 'a', pregunta: q('cero editada') })
    expect(e.preguntas.find((p) => p.id === 'a')?.sinVerificar).toBeUndefined()
  })

  it('quitar baja el total; agregar sube el total y va al final', () => {
    let e = reducir(base(), { tipo: 'quitar', id: 'a' })
    expect(e.total).toBe(2)
    expect(faltantes(e)).toBe(1)
    e = reducir(e, { tipo: 'agregar', id: 'nuevo', pregunta: q('otra') })
    expect(e.total).toBe(3)
    expect(e.preguntas.at(-1)).toMatchObject({ id: 'nuevo', indice: 3 })
  })
})

describe('completar las que faltan', () => {
  const cortado = () =>
    correr([
      { tipo: 'empezar', total: 4 },
      ev({ tipo: 'pregunta', id: 'a', indice: 0, pregunta: q('uno') }),
      ev({ tipo: 'pregunta', id: 'c', indice: 2, pregunta: q('tres') }),
      { tipo: 'cortado' },
    ])

  it('pide total - recibidas con previousQuestions = lo que llegó', () => {
    const e = cortado()
    const cuerpo = cuerpoParaCompletar({ subject: 'Mate', questionCount: 4, previousQuestions: [{ question: 'del banco' }], tiposAGarantizar: ['numeric'] }, e)
    expect(cuerpo.questionCount).toBe(2)
    expect(cuerpo.subject).toBe('Mate')
    expect((cuerpo.previousQuestions as { question: string }[]).map((p) => p.question)).toEqual(['del banco', 'uno', 'tres'])
    expect(cuerpo.tiposAGarantizar).toEqual([])
  })

  it('las nuevas ocupan los huecos, en orden, sin pisar las que ya estaban', () => {
    let e = cortado()
    expect(huecosLibres(e, 2)).toEqual([1, 3])
    e = reducir(e, { tipo: 'completar', huecos: huecosLibres(e, faltantes(e)) })
    expect(e.estado).toBe('generando')
    e = correr(
      [
        ev({ tipo: 'inicio', total: 2 }),
        ev({ tipo: 'pregunta', id: 'x', indice: 1, pregunta: q('nueva 2') }),
        ev({ tipo: 'pregunta', id: 'y', indice: 0, pregunta: q('nueva 1') }),
        ev({ tipo: 'fin', recibidas: 2, faltan: 0 }),
      ],
      e,
    )
    expect(e.total).toBe(4)
    expect(e.preguntas.map((p) => [p.id, p.indice])).toEqual([['a', 0], ['y', 1], ['c', 2], ['x', 3]])
    expect(e.estado).toBe('listo')
  })

  it('EQB15.1c · las que completan los huecos llevan el id del evento, no el q1 que trae el servidor', () => {
    let e = cortado()
    e = reducir(e, { tipo: 'completar', huecos: huecosLibres(e, faltantes(e)) })
    e = correr([ev({ tipo: 'inicio', total: 1 }), ev({ tipo: 'pregunta', id: 'z', indice: 0, pregunta: { ...q('nueva'), id: 'q1' } })], e)
    const nueva = e.preguntas.find((p) => p.id === 'z')!
    expect((nueva.pregunta as { id?: string }).id).toBe('z')
  })
})

describe('leer el cuerpo de la respuesta', () => {
  const flujo = (...pedazos: string[]) =>
    new ReadableStream<Uint8Array>({
      start(c) {
        const t = new TextEncoder()
        for (const p of pedazos) c.enqueue(t.encode(p))
        c.close()
      },
    })

  it('arma eventos partidos y marca que terminó', async () => {
    const texto = [codificarEvento({ tipo: 'inicio', total: 1 }), codificarEvento({ tipo: 'pregunta', id: 'a', indice: 0, pregunta: q('x') }), codificarEvento({ tipo: 'fin', recibidas: 1, faltan: 0 })].join('')
    const vistos: string[] = []
    const r = await leerStream(flujo(texto.slice(0, 30), texto.slice(30, 90), texto.slice(90)), (e) => vistos.push(e.tipo))
    expect(vistos).toEqual(['inicio', 'pregunta', 'fin'])
    expect(r.terminado).toBe(true)
  })

  it('sin fin ni error no terminó (la conexión se cortó)', async () => {
    const vistos: string[] = []
    const r = await leerStream(flujo(codificarEvento({ tipo: 'inicio', total: 3 })), (e) => vistos.push(e.tipo))
    expect(r.terminado).toBe(false)
    expect(vistos).toEqual(['inicio'])
  })

  it('una respuesta JSON de siempre se cuenta como stream', () => {
    const eventos = eventosDeRespuestaJson({ questions: [q('a'), q('b')] })
    expect(eventos.map((e) => e.tipo)).toEqual(['inicio', 'pregunta', 'pregunta', 'fin'])
    const e = correr([{ tipo: 'empezar', total: 2 }, ...eventos.map(ev)])
    expect(e.preguntas.map((p) => p.indice)).toEqual([0, 1])
    expect(e.estado).toBe('listo')
  })
})

describe('lotes de 3 a 4', () => {
  it.each([
    [1, [1]],
    [3, [3]],
    [4, [4]],
    [5, [3, 2]],
    [6, [3, 3]],
    [10, [4, 3, 3]],
    [15, [4, 4, 4, 3]],
    [0, []],
  ])('%i preguntas', (n, esperado) => {
    const lotes = repartirEnLotes(n)
    expect(lotes).toEqual(esperado)
    expect(lotes.reduce((a, b) => a + b, 0)).toBe(n)
  })

  it('el total pedido usa 10 si no es un entero válido', () => {
    expect(totalPedido({ questionCount: 7 })).toBe(7)
    expect(totalPedido({ questionCount: 'muchas' })).toBe(10)
    expect(totalPedido({})).toBe(10)
  })
})

describe('cobertura de temas entre lotes', () => {
  it('con más temas que lotes, cada lote tiene los suyos y entre todos están todos', () => {
    const r = repartirTemas(['a', 'b', 'c', 'd', 'e'], 3)
    expect(r.map((l) => l.temas)).toEqual([['a', 'd'], ['b', 'e'], ['c']])
    expect(r.every((l) => l.enfoque === undefined)).toBe(true)
  })

  it('con menos temas que lotes, todos ven todos pero se enfocan en uno distinto', () => {
    const r = repartirTemas(['a', 'b'], 3)
    expect(r.map((l) => l.enfoque)).toEqual(['a', 'b', 'a'])
    expect(r.every((l) => l.temas.length === 2)).toBe(true)
  })

  it('un solo lote ve todo, sin enfoque', () => {
    expect(repartirTemas(['a', 'b'], 1)).toEqual([{ temas: ['a', 'b'] }])
  })
})

describe('AS0 · sinVerificar', () => {
  it('el reductor guarda sinVerificar sólo cuando viene marcada', () => {
    const e = correr([
      { tipo: 'empezar', total: 2 },
      ev({ tipo: 'pregunta', id: 'a', indice: 0, pregunta: q('primera'), sinVerificar: true }),
      ev({ tipo: 'pregunta', id: 'b', indice: 1, pregunta: q('segunda') }),
    ])
    expect(e.preguntas[0].sinVerificar).toBe(true)
    expect('sinVerificar' in e.preguntas[1]).toBe(false)
  })
})

describe('BA3 · el código del error', () => {
  it('un error del stream con codigo lo guarda; empezar de nuevo lo borra', () => {
    const e = correr([{ tipo: 'empezar', total: 5 }, ev({ tipo: 'error', mensaje: 'La IA no responde', status: 503, codigo: 'ia_no_disponible' })])
    expect(e).toMatchObject({ estado: 'error', codigo: 'ia_no_disponible' })
    expect(reducir(e, { tipo: 'empezar', total: 5 }).codigo).toBeNull()
  })
  it('un error sin código deja codigo en null; un fallo previo al stream puede traerlo', () => {
    expect(correr([{ tipo: 'empezar', total: 5 }, ev({ tipo: 'error', mensaje: 'x' })]).codigo).toBeNull()
    expect(correr([{ tipo: 'empezar', total: 5 }, { tipo: 'fallo', mensaje: 'x', codigo: 'ia_no_disponible' }]).codigo).toBe('ia_no_disponible')
  })
})
