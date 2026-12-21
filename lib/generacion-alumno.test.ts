import { describe, expect, it } from 'vitest'
import { abrirStream, esRespuestaDeStream } from '@/lib/generacion-alumno'
import { TIPO_NDJSON, codificarEvento, type EventoDeGeneracion } from '@/lib/stream-generacion'
import type { Question } from '@/lib/types'

const q = (id: string) => ({ id, type: 'multiple_choice', topic: 't', topicName: 'T', question: id, explanation: 'x', options: ['a', 'b'], correctAnswer: 0 }) as Question
const pregunta = (id: string, indice: number, extra: object = {}): EventoDeGeneracion => ({ tipo: 'pregunta', id: `q-${id}`, indice, pregunta: q(id), ...extra })

/** Un cuerpo que entrega cada pedazo por separado; si `cortar`, falla en vez de cerrar. */
function cuerpo(pedazos: string[], cortar = false) {
  const codificador = new TextEncoder()
  let i = 0
  return new ReadableStream<Uint8Array>({
    pull(c) {
      if (i < pedazos.length) c.enqueue(codificador.encode(pedazos[i++]))
      else if (cortar) c.error(new Error('corte'))
      else c.close()
    },
  })
}
const lineas = (...e: EventoDeGeneracion[]) => e.map(codificarEvento)

describe('esRespuestaDeStream', () => {
  it('sólo con 2xx, cuerpo y content-type ndjson', () => {
    const h = (t: string) => new Headers({ 'content-type': t })
    expect(esRespuestaDeStream({ ok: true, headers: h(`${TIPO_NDJSON}; charset=utf-8`), body: {} })).toBe(true)
    expect(esRespuestaDeStream({ ok: true, headers: h('application/json'), body: {} })).toBe(false)
    expect(esRespuestaDeStream({ ok: false, headers: h(TIPO_NDJSON), body: {} })).toBe(false)
    expect(esRespuestaDeStream({ ok: true, body: {} })).toBe(false)
  })
})

describe('CQ1 · el cobro del diagnóstico en el inicio', () => {
  const COBRO = { emitidoEn: 1_800_000_000_000, firma: 'firma-de-prueba' }

  it('abre con el cobro que trajo el inicio', async () => {
    const a = await abrirStream(cuerpo(lineas({ tipo: 'inicio', total: 4, cobro: COBRO }, pregunta('a', 0))), 10)
    expect(a.tipo).toBe('abierto')
    if (a.tipo === 'abierto') expect(a.cobro).toEqual(COBRO)
  })

  it('sin cobro en el inicio (práctica, simulacro, tareas) no inventa uno', async () => {
    const a = await abrirStream(cuerpo(lineas({ tipo: 'inicio', total: 4 }, pregunta('a', 0))), 10)
    if (a.tipo === 'abierto') expect(a).not.toHaveProperty('cobro')
    expect(a.tipo).toBe('abierto')
  })

  it('un stream que se corta sin ninguna pregunta no abre nada, aunque el inicio trajera el cobro', async () => {
    const a = await abrirStream(cuerpo(lineas({ tipo: 'inicio', total: 4, cobro: COBRO }, { tipo: 'error', mensaje: 'no', status: 502 })), 10)
    expect(a.tipo).toBe('vacio')
    expect(a).not.toHaveProperty('cobro')
  })
})

describe('abrirStream', () => {
  it('abre con la primera pregunta (sin esperar el fin) y el total del inicio', async () => {
    const a = await abrirStream(cuerpo(lineas({ tipo: 'inicio', total: 4 }, pregunta('a', 0))), 10)
    expect(a.tipo).toBe('abierto')
    if (a.tipo !== 'abierto') return
    expect(a.total).toBe(4)
    expect(a.primera.id).toBe('a')
  })

  it('reparte el resto en orden de llegada y dice si cerró con fin', async () => {
    const a = await abrirStream(cuerpo(lineas({ tipo: 'inicio', total: 3 }, pregunta('b', 1), pregunta('a', 0), pregunta('c', 2), { tipo: 'fin', recibidas: 3, faltan: 0 })), 3)
    if (a.tipo !== 'abierto') throw new Error('debía abrir')
    const vistas: string[] = []
    const r = await a.seguir((p) => void vistas.push(p.id))
    expect(a.primera.id).toBe('b')
    expect(vistas).toEqual(['a', 'c'])
    expect(r.terminado).toBe(true)
  })

  it('una línea partida entre pedazos se arma bien', async () => {
    const todo = lineas({ tipo: 'inicio', total: 2 }, pregunta('a', 0), pregunta('b', 1), { tipo: 'fin', recibidas: 2, faltan: 0 }).join('')
    const a = await abrirStream(cuerpo([todo.slice(0, 40), todo.slice(40, 130), todo.slice(130)]), 2)
    if (a.tipo !== 'abierto') throw new Error('debía abrir')
    const vistas: string[] = []
    await a.seguir((p) => void vistas.push(p.id))
    expect(vistas).toEqual(['b'])
  })

  it('una pregunta sin verificar no se muestra', async () => {
    const a = await abrirStream(cuerpo(lineas({ tipo: 'inicio', total: 2 }, pregunta('x', 0, { sinVerificar: true }), pregunta('a', 1), { tipo: 'fin', recibidas: 2, faltan: 0 })), 2)
    if (a.tipo !== 'abierto') throw new Error('debía abrir')
    expect(a.primera.id).toBe('a')
  })

  it('si el stream se corta tras la primera, seguir termina con terminado=false', async () => {
    const a = await abrirStream(cuerpo(lineas({ tipo: 'inicio', total: 5 }, pregunta('a', 0), pregunta('b', 1)), true), 5)
    if (a.tipo !== 'abierto') throw new Error('debía abrir')
    const vistas: string[] = []
    const r = await a.seguir((p) => void vistas.push(p.id))
    expect(vistas).toEqual(['b'])
    expect(r.terminado).toBe(false)
  })

  it('si quien escucha devuelve false, se deja de leer', async () => {
    const a = await abrirStream(cuerpo(lineas({ tipo: 'inicio', total: 4 }, pregunta('a', 0), pregunta('b', 1), pregunta('c', 2))), 4)
    if (a.tipo !== 'abierto') throw new Error('debía abrir')
    const vistas: string[] = []
    await a.seguir((p) => {
      vistas.push(p.id)
      return false
    })
    expect(vistas).toEqual(['b'])
  })

  it('sin ninguna pregunta: vacío, con el mensaje del error si lo hubo', async () => {
    const e = await abrirStream(cuerpo(lineas({ tipo: 'inicio', total: 4 }, { tipo: 'error', mensaje: 'No salió', status: 409 })), 4)
    expect(e).toEqual({ tipo: 'vacio', mensaje: 'No salió', status: 409 })
    const corte = await abrirStream(cuerpo(lineas({ tipo: 'inicio', total: 4 }), true), 4)
    expect(corte).toEqual({ tipo: 'vacio' })
    const solo = await abrirStream(cuerpo(lineas({ tipo: 'inicio', total: 4 }, { tipo: 'fin', recibidas: 0, faltan: 4 })), 4)
    expect(solo.tipo).toBe('vacio')
  })

  it('sin inicio usa lo pedido', async () => {
    const a = await abrirStream(cuerpo(lineas(pregunta('a', 0))), 7)
    if (a.tipo !== 'abierto') throw new Error('debía abrir')
    expect(a.total).toBe(7)
  })
})
