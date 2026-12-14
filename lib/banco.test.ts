import { describe, expect, it } from 'vitest'
import { armarBanco, cuantasGenerar, facetasDelBanco, filtrosDentroDeLasFacetas, sumarDelBanco, unidadesDelPrograma, type FilaDelBanco } from './banco'

const units = [
  { name: 'Unidad 1: Mercados', topics: [{ id: 'u1t1', name: 'Oferta y demanda' }, { id: 'u1t2', name: 'Elasticidad' }] },
  { name: 'Unidad 2: Macro', topics: [{ id: 'u2t1', name: 'Inflación' }] },
]
const fila = (quizId: number, indice: number, pregunta: Record<string, unknown>, extra: Partial<FilaDelBanco> = {}): FilaDelBanco => ({
  quizId,
  indice,
  titulo: `Cuestionario ${quizId}`,
  materiaId: 7,
  materia: 'Economía',
  creadoEl: `2026-11-${10 + quizId}T10:00:00Z`,
  pregunta,
  valor: null,
  ...extra,
})
const mc = (texto: string, topic = 'u1t1', topicName = 'Oferta y demanda') => ({ type: 'multiple_choice', question: texto, options: ['a', 'b'], correctAnswer: 0, topic, topicName })

const FILAS: FilaDelBanco[] = [
  fila(1, 0, mc('¿Qué pasa con la demanda si sube el precio?')),
  fila(1, 1, mc('¿Qué mide la inflación?', 'u2t1', 'Inflación'), { valor: -1 }),
  fila(2, 0, mc('¿Qué pasa con la demanda si sube el precio?'), { valor: 1 }),
  fila(2, 1, { type: 'true_false', question: 'La elasticidad mide la sensibilidad.', correctAnswer: true, topic: 'u1t2', topicName: 'Elasticidad' }),
  fila(3, 0, { type: 'matching', question: 'Uní cada concepto.', pairs: [{ left: 'A', right: '1' }], topicName: 'Elasticidad' }, { materiaId: null, materia: 'Sin materia' }),
  fila(3, 1, { nada: true }),
]
const unidades = new Map([[7, unidadesDelPrograma(units)]])

describe('la guardada gana sin ocultar (AP3)', () => {
  it('guardada sin materia + derivada con materia, filtro por materia: aparece una sola vez, con la materia y el pulgar de la derivada', () => {
    const p = mc('¿Qué es la oferta?')
    const filas = [fila(1, 0, p, { valor: 1 }), fila(0, 0, p, { materiaId: null, materia: '', guardadaId: 5 })]
    const r = armarBanco(filas, unidades, { materiaId: 7, valoracion: 'arriba' })
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ clave: 'g:5', guardadaId: 5, materiaId: 7, valoracion: 'arriba' })
  })
  it('si la guardada no pasa un filtro, la derivada tampoco aparece repetida (no hay doble)', () => {
    const p = mc('¿Qué es la oferta?')
    const filas = [fila(1, 0, p), fila(0, 0, p, { guardadaId: 5 })]
    expect(armarBanco(filas, unidades, { soloGuardadas: true })).toHaveLength(1)
    expect(armarBanco(filas, unidades)).toHaveLength(1)
  })
})

describe('el banco de preguntas (W1)', () => {
  it('una sola vez cada pregunta (la más nueva), con su unidad, tema, tipo y pulgar', () => {
    const banco = armarBanco(FILAS, unidades)
    expect(banco.map((b) => b.clave)).toEqual(['3:0', '2:0', '2:1', '1:1'])
    expect(banco.find((b) => b.clave === '2:0')).toMatchObject({ unidad: 'Unidad 1: Mercados', tema: 'Oferta y demanda', valoracion: 'arriba' })
    expect(banco.find((b) => b.clave === '1:1')).toMatchObject({ unidad: 'Unidad 2: Macro', valoracion: 'abajo' })
    expect(banco.find((b) => b.clave === '3:0')?.unidad).toBeNull()
  })

  it('filtra por texto (sin tildes), materia, unidad, tema, tipo y valoración', () => {
    expect(armarBanco(FILAS, unidades, { texto: 'inflacion' }).map((b) => b.clave)).toEqual(['1:1'])
    expect(armarBanco(FILAS, unidades, { materiaId: 7 }).length).toBe(3)
    expect(armarBanco(FILAS, unidades, { unidad: 'Unidad 2: Macro' }).map((b) => b.clave)).toEqual(['1:1'])
    expect(armarBanco(FILAS, unidades, { tema: 'Elasticidad' }).map((b) => b.clave)).toEqual(['3:0', '2:1'])
    expect(armarBanco(FILAS, unidades, { tipo: 'true_false' }).map((b) => b.clave)).toEqual(['2:1'])
    expect(armarBanco(FILAS, unidades, { valoracion: 'abajo' }).map((b) => b.clave)).toEqual(['1:1'])
    // El texto busca también en los pares del emparejamiento.
    expect(armarBanco(FILAS, unidades, { texto: 'unI cada' }).map((b) => b.clave)).toEqual(['3:0'])
  })

  it('las facetas salen del banco', () => {
    const f = facetasDelBanco(armarBanco(FILAS, unidades))
    expect(f.materias).toEqual([{ id: 7, nombre: 'Economía' }])
    expect(f.unidades).toEqual(['Unidad 1: Mercados', 'Unidad 2: Macro'])
    expect(f.tipos.sort()).toEqual(['matching', 'multiple_choice', 'true_false'])
  })

  it('las facetas se acotan por materia y unidad, y los temas no se repiten', () => {
    const filas = [
      ...FILAS,
      fila(4, 0, mc('Otra de oferta.', 'u1t1', 'Oferta y Demanda ')),
      fila(5, 0, mc('Algo de otra materia.', 'x', 'Tema ajeno'), { materiaId: 9, materia: 'Historia' }),
    ]
    const banco = armarBanco(filas, unidades)
    expect(facetasDelBanco(banco).temas).toContain('Tema ajeno')
    const deEconomia = facetasDelBanco(banco, { materiaId: 7 })
    expect(deEconomia.temas).not.toContain('Tema ajeno')
    expect(deEconomia.temas.filter((t) => t.toLowerCase().trim() === 'oferta y demanda')).toHaveLength(1)
    expect(facetasDelBanco(banco, { materiaId: 7, unidad: 'Unidad 2: Macro' }).temas).toEqual(['Inflación'])
    // Elegir el tema deduplicado trae las dos grafías.
    expect(armarBanco(filas, unidades, { tema: 'Oferta y demanda' }).length).toBeGreaterThanOrEqual(2)
  })

  it('sumar del banco: las elegidas primero, ids nuevos, y la IA completa el resto', () => {
    expect(cuantasGenerar(10, 3)).toBe(7)
    expect(cuantasGenerar(2, 5)).toBe(0)
    const final = sumarDelBanco([{ id: 'q9', question: 'del banco' }], [{ id: 'q1', question: 'nueva' }])
    expect(final.map((q) => q.id)).toEqual(['q1', 'q2'])
    expect(final[0]).toMatchObject({ question: 'del banco' })
  })
})

describe('guardadas en el banco (AP3)', () => {
  it('se suman, se marcan con su id y ganan sobre la misma pregunta de una tarea', () => {
    const guardada = fila(0, 0, mc('¿Qué pasa con la demanda si sube el precio?'), { guardadaId: 5, creadoEl: '2026-01-01T00:00:00Z' })
    const banco = armarBanco([...FILAS, guardada], unidades)
    const esa = banco.filter((b) => String(b.pregunta.question).startsWith('¿Qué pasa con la demanda'))
    expect(esa).toHaveLength(1)
    expect(esa[0]).toMatchObject({ clave: 'g:5', guardadaId: 5 })
  })
  it('filtra sólo las guardadas', () => {
    const guardada = fila(0, 0, mc('Una guardada propia'), { guardadaId: 9 })
    const solo = armarBanco([...FILAS, guardada], unidades, { soloGuardadas: true })
    expect(solo.map((b) => b.guardadaId)).toEqual([9])
  })
})

describe('filtrosDentroDeLasFacetas (BM2c)', () => {
  const facetas = { unidades: ['Álgebra'], temas: ['Ecuaciones', 'Sumas'] }
  const base = { texto: '', unidad: '', tema: '' }
  it('una unidad que no está entre las opciones se limpia, y con ella el tema', () => {
    expect(filtrosDentroDeLasFacetas({ ...base, unidad: 'Geometría', tema: 'Ecuaciones' }, facetas)).toEqual(base)
  })
  it('un tema que no está se limpia y la unidad válida se conserva', () => {
    expect(filtrosDentroDeLasFacetas({ ...base, unidad: 'Álgebra', tema: 'Otro' }, facetas)).toEqual({ ...base, unidad: 'Álgebra' })
  })
  it('un tema válido (aunque cambie mayúscula o tilde) no se toca y devuelve el mismo objeto', () => {
    const f = { ...base, unidad: 'Álgebra', tema: 'ecuaciones' }
    expect(filtrosDentroDeLasFacetas(f, facetas)).toBe(f)
  })
  it('sin filtros no hace nada', () => {
    expect(filtrosDentroDeLasFacetas(base, facetas)).toBe(base)
  })
})

describe('BO5 · filtro por claves', () => {
  it('con `claves` sólo vuelven esas preguntas', () => {
    const todas = armarBanco(FILAS, unidades)
    const dos = armarBanco(FILAS, unidades, { claves: [todas[0].clave, todas[2].clave] })
    expect(dos.map((x) => x.clave)).toEqual([todas[0].clave, todas[2].clave])
  })
  it('una lista vacía de claves no deja pasar nada; sin `claves`, todo', () => {
    expect(armarBanco(FILAS, unidades, { claves: [] })).toEqual([])
    expect(armarBanco(FILAS, unidades).length).toBeGreaterThan(0)
  })
})
