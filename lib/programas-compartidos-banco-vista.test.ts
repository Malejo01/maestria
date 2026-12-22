import { describe, expect, it } from 'vitest'
import { BANCO_DEL_PROGRAMA } from './textos'
import { armarVistaDelBanco, respuestaCorrectaLegible, claveDeTema, PREGUNTAS_POR_TEMA_DEL_BANCO } from './programas-compartidos-banco'

// Datos ficticios.
const TEMARIO = [
  { id: 'u-1', name: 'Límites', topics: [{ id: 'u-1-t-1', name: 'Tema A' }, { id: 'u-1-t-2', name: 'Tema B' }] },
  { id: 'u-2', name: 'Derivadas', topics: [{ id: 'u-2-t-1', name: 'Tema C' }] },
]
const COSTOS = { generacion: { mediana: 0.02, p90: 0.04 }, verificador: { mediana: 0.01, p90: 0.02 }, verificacionesPorGeneracion: 1 }
const stock = (nombre: string, activas: number, retiradas: number, unidad = 'Límites') => ({ temaClave: claveDeTema(nombre), temaNombre: nombre, unidadClave: claveDeTema(unidad), activas, retiradas })

describe('armarVistaDelBanco (COM2g)', () => {
  it('numera las unidades desde 1, cuenta activas y retiradas por tema y calcula lo que falta', () => {
    const v = armarVistaDelBanco({ temario: TEMARIO, stock: [stock('Tema A', 12, 1), stock('Tema B', 15, 0)], preguntas: [], costos: COSTOS })
    expect(v.unidades.map((u) => [u.numero, u.nombre])).toEqual([[1, 'Límites'], [2, 'Derivadas']])
    expect(v.unidades[0].temas.map((t) => [t.nombre, t.activas, t.retiradas])).toEqual([['Tema A', 12, 1], ['Tema B', 15, 0]])
    expect(v.unidades[0].faltan).toBe(PREGUNTAS_POR_TEMA_DEL_BANCO - 12)
    // Un tema sin ninguna fila en el banco arranca en 0.
    expect(v.unidades[1].temas[0]).toMatchObject({ nombre: 'Tema C', activas: 0, retiradas: 0 })
    expect(v.unidades[1].faltan).toBe(PREGUNTAS_POR_TEMA_DEL_BANCO)
  })

  it('una unidad completa no falta nada, y un tema con más de 15 no resta de otro', () => {
    const v = armarVistaDelBanco({ temario: TEMARIO, stock: [stock('Tema A', 20, 0), stock('Tema B', 10, 0)], preguntas: [], costos: null })
    expect(v.unidades[0].faltan).toBe(5)
  })

  it('el estimado de cada unidad sale de los costos que entran por parámetro; sin costos no hay estimado', () => {
    const con = armarVistaDelBanco({ temario: TEMARIO, stock: [], preguntas: [], costos: COSTOS })
    expect(con.unidades[0].estimado?.p90Usd).toBeGreaterThan(con.unidades[1].estimado?.p90Usd ?? Infinity) // 2 temas cuestan más que 1
    expect(con.unidades[0].estimado?.sinMedir).toBe(false)
    expect(armarVistaDelBanco({ temario: TEMARIO, stock: [], preguntas: [], costos: { ...COSTOS, sinMedir: true } }).unidades[0].estimado?.sinMedir).toBe(true)
    expect(armarVistaDelBanco({ temario: TEMARIO, stock: [], preguntas: [], costos: null }).unidades[0].estimado).toBeNull()
  })

  it('lo de un tema renombrado en el temario queda en «sin tema», con sus preguntas', () => {
    const p = { id: 9, temaClave: claveDeTema('Tema viejo'), tipo: 'multiple_choice', texto: '¿Cuánto es 1 más 1?', huella: 'abc' }
    const v = armarVistaDelBanco({ temario: TEMARIO, stock: [stock('Tema A', 3, 0), stock('Tema viejo', 4, 1)], preguntas: [p], costos: null })
    expect(v.sinTema).toEqual([{ clave: claveDeTema('Tema viejo'), nombre: 'Tema viejo', activas: 4, retiradas: 1, preguntas: [p], listaRetiradas: [] }])
    expect(v.unidades.flatMap((u) => u.temas.map((t) => t.nombre))).not.toContain('Tema viejo')
  })

  it('cada pregunta va en el tema de su clave; un temario roto no lanza', () => {
    const p = { id: 1, temaClave: claveDeTema('Tema A'), tipo: 'multiple_choice', texto: 'x', huella: 'h' }
    const v = armarVistaDelBanco({ temario: TEMARIO, stock: [stock('Tema A', 1, 0)], preguntas: [p], costos: null })
    expect(v.unidades[0].temas[0].preguntas).toEqual([p])
    expect(v.unidades[0].temas[1].preguntas).toEqual([])
    expect(armarVistaDelBanco({ temario: null, stock: [], preguntas: [], costos: null })).toEqual({ unidades: [], sinTema: [] })
  })
})

describe('COM9d: retiradas y respuesta legible', () => {
  it('cada retirada va en el tema de su clave', () => {
    const r = { id: 3, temaClave: claveDeTema('Tema A'), tipo: 'multiple_choice', texto: 'x', huella: 'h' }
    const v = armarVistaDelBanco({ temario: TEMARIO, stock: [stock('Tema A', 1, 1)], preguntas: [], retiradas: [r], costos: null })
    expect(v.unidades[0].temas[0].listaRetiradas).toEqual([r])
    expect(v.unidades[0].temas[1].listaRetiradas).toEqual([])
  })

  it('la respuesta correcta se escribe según el tipo', () => {
    expect(respuestaCorrectaLegible({ options: ['a', 'b'], correctAnswer: 1 })).toBe('b')
    expect(respuestaCorrectaLegible({ correctAnswer: true })).toBe('Verdadero')
    expect(respuestaCorrectaLegible({ correctAnswer: 0.5 })).toBe('0.5')
    expect(respuestaCorrectaLegible({ options: ['a', 'b', 'c'], correctAnswers: [0, 2] })).toBe('a · c')
    expect(respuestaCorrectaLegible({ acceptedAnswers: ['x', 'y'] })).toBe('x · y')
    expect(respuestaCorrectaLegible(null)).toBe('')
    expect(respuestaCorrectaLegible({ options: ['a'], correctAnswer: 5 })).toBe('')
    expect(respuestaCorrectaLegible({ correctAnswer: false })).toBe(BANCO_DEL_PROGRAMA.preguntas.falso)
    // Un tipo de opción sin `options` no devuelve el índice.
    expect(respuestaCorrectaLegible({ type: 'multiple_choice', options: undefined, correctAnswer: 2 })).toBe('')
    expect(respuestaCorrectaLegible({ type: 'multiple_choice', correctAnswer: 2 })).toBe('')
  })
})

