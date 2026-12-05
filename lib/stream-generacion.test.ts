import { describe, expect, it } from 'vitest'
import { codificarEvento, crearLectorDeEventos, idDePregunta, pideStream, type EventoDeGeneracion } from './stream-generacion'

const pregunta = { id: '1', question: '¿2 + 2?', question_type: 'multiple_choice', options: ['3', '4'], correctAnswer: 1 } as never

describe('contrato del stream de generación', () => {
  it('reconoce el pedido de streaming por Accept', () => {
    expect(pideStream(new Headers({ accept: 'application/x-ndjson' }))).toBe(true)
    expect(pideStream(new Headers({ accept: 'application/json' }))).toBe(false)
    expect(pideStream(new Headers())).toBe(false)
  })

  it('codifica una línea por evento y la lee de vuelta', () => {
    const eventos: EventoDeGeneracion[] = [
      { tipo: 'inicio', total: 2 },
      { tipo: 'pregunta', id: 'q-a', indice: 1, pregunta },
      { tipo: 'aviso', mensaje: 'Faltó un tipo' },
      { tipo: 'fin', recibidas: 1, faltan: 1 },
    ]
    const texto = eventos.map(codificarEvento).join('')
    expect(texto.split('\n').filter(Boolean)).toHaveLength(4)
    const lector = crearLectorDeEventos()
    expect([...lector.empujar(texto), ...lector.cerrar()]).toEqual(eventos)
  })

  it('arma eventos partidos en varios pedazos', () => {
    const texto = codificarEvento({ tipo: 'pregunta', id: 'q-b', indice: 0, pregunta }) + codificarEvento({ tipo: 'fin', recibidas: 1, faltan: 0 })
    const lector = crearLectorDeEventos()
    const leidos: EventoDeGeneracion[] = []
    for (let i = 0; i < texto.length; i += 7) leidos.push(...lector.empujar(texto.slice(i, i + 7)))
    leidos.push(...lector.cerrar())
    expect(leidos.map((e) => e.tipo)).toEqual(['pregunta', 'fin'])
  })

  it('descarta líneas rotas o desconocidas sin cortar', () => {
    const lector = crearLectorDeEventos()
    const leidos = lector.empujar('{"tipo":"inicio","total":3}\n{roto\n{"tipo":"otro"}\n{"tipo":"pregunta","id":"","indice":0,"pregunta":{}}\n')
    expect(leidos).toEqual([{ tipo: 'inicio', total: 3 }])
  })

  it('procesa la última línea sin salto al cerrar', () => {
    const lector = crearLectorDeEventos()
    expect(lector.empujar('{"tipo":"error","mensaje":"x","status":502}')).toEqual([])
    expect(lector.cerrar()).toEqual([{ tipo: 'error', mensaje: 'x', status: 502 }])
  })

  it('genera ids distintos y con prefijo', () => {
    const a = idDePregunta()
    const b = idDePregunta()
    expect(a).toMatch(/^q-/)
    expect(a).not.toBe(b)
  })
})
