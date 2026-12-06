import { describe, expect, it } from 'vitest'
import {
  abiertosDeLaColumna,
  abiertosVivos,
  ejerciciosPorTema,
  filtrarUnidades,
  idsDelTemario,
  temasPedidosAbiertos,
  validarTemasElegidos,
} from './practica-temas'

const unidades = [
  { id: 'u1', name: 'Números', topics: [{ id: 't1', name: 'Suma' }, { id: 't2', name: 'Resta' }] },
  { id: 'u2', name: 'Geometría', topics: [{ id: 't3', name: 'Áreas' }] },
  { id: 'u3', name: 'Vacía', topics: [] },
]

describe('AK1 · idsDelTemario', () => {
  it('junta los ids de todos los temas, sin repetir', () => {
    expect(idsDelTemario(unidades)).toEqual(['t1', 't2', 't3'])
    expect(idsDelTemario([{ id: 'a', name: 'A', topics: [{ id: 'x', name: 'X' }, { id: 'x', name: 'X2' }] }])).toEqual(['x'])
  })
  it('tolera basura', () => {
    expect(idsDelTemario(null)).toEqual([])
    expect(idsDelTemario([{ topics: [{ id: 5 }, { id: '' }, null] }] as never)).toEqual([])
  })
})

describe('AK1 · abiertosDeLaColumna (la válvula de la 056)', () => {
  it('NULL, ausente, vacío o inválido: todo el temario (null)', () => {
    expect(abiertosDeLaColumna(null)).toBeNull()
    expect(abiertosDeLaColumna(undefined)).toBeNull()
    expect(abiertosDeLaColumna([])).toBeNull()
    expect(abiertosDeLaColumna('t1')).toBeNull()
    expect(abiertosDeLaColumna({ a: 1 })).toBeNull()
  })
  it('una lista de ids: la lista, sin repetidos ni no-textos', () => {
    expect(abiertosDeLaColumna(['t1', 't1', 7, ' ', 't3'])).toEqual(['t1', 't3'])
  })
})

describe('AK1 · validarTemasElegidos', () => {
  it('null: volver a todo el temario', () => {
    expect(validarTemasElegidos(unidades, null)).toEqual({ ok: true, temas: null })
  })
  it('ids del programa: se aceptan, en el orden del temario y sin repetir', () => {
    expect(validarTemasElegidos(unidades, ['t3', 't1', 't1'])).toEqual({ ok: true, temas: ['t1', 't3'] })
  })
  it('si eligió todos, queda como todo el temario (null)', () => {
    expect(validarTemasElegidos(unidades, ['t1', 't2', 't3'])).toEqual({ ok: true, temas: null })
  })
  it('lista vacía: no se acepta (para volver a todo se manda null)', () => {
    expect(validarTemasElegidos(unidades, [])).toEqual({ ok: false, motivo: 'vacio' })
  })
  it('un id que no es del programa: rechazo', () => {
    expect(validarTemasElegidos(unidades, ['t1', 'zzz'])).toEqual({ ok: false, motivo: 'fuera_del_temario' })
  })
  it('algo que no es lista: rechazo', () => {
    expect(validarTemasElegidos(unidades, 't1')).toEqual({ ok: false, motivo: 'formato' })
    expect(validarTemasElegidos(unidades, [1])).toEqual({ ok: false, motivo: 'formato' })
    expect(validarTemasElegidos(unidades, undefined)).toEqual({ ok: false, motivo: 'formato' })
  })
})

describe('AK1 · filtrarUnidades', () => {
  it('sin lista: el temario entero', () => {
    expect(filtrarUnidades(unidades, null)).toBe(unidades)
  })
  it('con lista: sólo esos temas, y se van las unidades que quedan sin temas', () => {
    expect(filtrarUnidades(unidades, ['t3'])).toEqual([{ id: 'u2', name: 'Geometría', topics: [{ id: 't3', name: 'Áreas' }] }])
    expect(filtrarUnidades(unidades, ['t2', 't3']).map((u) => u.id)).toEqual(['u1', 'u2'])
  })
  it('conserva los demás campos de la unidad y del tema', () => {
    const con = [{ id: 'u1', name: 'N', caracter: 'teorico', topics: [{ id: 't1', name: 'S', group: 'g' }] }]
    expect(filtrarUnidades(con as never, ['t1'])).toEqual(con)
  })
})

describe('AK1 · temasPedidosAbiertos', () => {
  const abiertos = ['t1', 't3']
  it('sin lista: todo vale', () => {
    expect(temasPedidosAbiertos([{ id: 't2' }], null)).toBe(true)
  })
  it('todos dentro de la lista: vale', () => {
    expect(temasPedidosAbiertos([{ id: 't1' }, { id: 't3' }], abiertos)).toBe(true)
  })
  it('uno fuera, o sin id, o ninguno: no vale', () => {
    expect(temasPedidosAbiertos([{ id: 't1' }, { id: 't2' }], abiertos)).toBe(false)
    expect(temasPedidosAbiertos([{ name: 'Suma' }], abiertos)).toBe(false)
    expect(temasPedidosAbiertos([], abiertos)).toBe(false)
    expect(temasPedidosAbiertos(undefined, abiertos)).toBe(false)
  })
})

describe('AK1 · abiertosVivos (temas que ya no están en el programa)', () => {
  it('sin lista: null', () => expect(abiertosVivos(unidades, null)).toBeNull())
  it('descarta los que ya no existen', () => expect(abiertosVivos(unidades, ['t1', 'viejo'])).toEqual(['t1']))
  it('si ninguno sigue vivo: todo el temario (null)', () => expect(abiertosVivos(unidades, ['viejo'])).toBeNull())
})

describe('AQ2 · ejerciciosPorTema', () => {
  const unidades = [{ id: 'u1', name: 'N', topics: [{ id: 't1', name: 'Números racionales' }, { id: 't2', name: 'Resta' }] }]
  it('empareja por nombre (sin tildes ni mayúsculas), suma y descarta lo que ya no está en el programa', () => {
    expect(
      ejerciciosPorTema(unidades, [
        { topic_name: 'numeros  RACIONALES', total: 4 },
        { topic_name: 'Números racionales', total: 2 },
        { topic_name: 'Tema que ya no está', total: 9 },
        { topic_name: 'Resta', total: 0 },
        { topic_name: null, total: 3 },
      ]),
    ).toEqual({ t1: 6 })
  })
  it('sin temario o sin filas: vacío', () => {
    expect(ejerciciosPorTema(null, [{ topic_name: 'x', total: 1 }])).toEqual({})
    expect(ejerciciosPorTema(unidades, [])).toEqual({})
  })
})
