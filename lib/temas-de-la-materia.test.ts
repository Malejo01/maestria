import { describe, expect, it } from 'vitest'
import { leerQuitados, repartirTemas, temarioCompleto } from './temas-de-la-materia'
import type { ProgramUnit } from './types'

const t = (id: string, name = id) => ({ id, name, origin: 'custom' as const })
const base = (): ProgramUnit[] => [
  { id: 'u1', name: 'Unidad 1', topics: [t('a'), t('basura', 'Instituto Ficticio de Prueba'), t('b')] },
  { id: 'u2', name: 'Unidad 2', caracter: 'teorico' as never, topics: [t('c'), t('d')] },
  { id: 'u3', name: 'Unidad 3', topics: [t('e')] },
]
const todos = ['a', 'basura', 'b', 'c', 'd', 'e']
const sin = (...ids: string[]) => todos.filter((x) => !ids.includes(x))
const ids = (us: ProgramUnit[]) => us.map((u) => `${u.id}:${u.topics.map((x) => x.id).join(',')}`)

describe('CH1 · repartirTemas', () => {
  it('quitar un tema lo manda a quitados con su unidad y posición; se conservan ids y orden', () => {
    const r = repartirTemas(base(), [], sin('basura'))
    expect(ids(r.unidades)).toEqual(['u1:a,b', 'u2:c,d', 'u3:e'])
    expect(r.quitados).toHaveLength(1)
    expect(r.quitados[0]).toMatchObject({ tema: { id: 'basura', name: 'Instituto Ficticio de Prueba' }, unidad: { id: 'u1' }, posUnidad: 0, posTema: 1 })
  })

  it('quitar todos los temas de una unidad saca la unidad', () => {
    const r = repartirTemas(base(), [], sin('e'))
    expect(ids(r.unidades)).toEqual(['u1:a,basura,b', 'u2:c,d'])
    expect(r.quitados[0].unidad.id).toBe('u3')
  })

  it('volver a poner un tema lo devuelve a su unidad y posición', () => {
    const quitado = repartirTemas(base(), [], sin('basura'))
    const vuelto = repartirTemas(quitado.unidades, quitado.quitados, todos)
    expect(vuelto.unidades).toEqual(base())
    expect(vuelto.quitados).toEqual([])
  })

  it('volver a poner un tema de una unidad que había salido entera la devuelve en su lugar, con su carácter', () => {
    const q1 = repartirTemas(base(), [], sin('c', 'd'))
    expect(ids(q1.unidades)).toEqual(['u1:a,basura,b', 'u3:e'])
    const q2 = repartirTemas(q1.unidades, q1.quitados, sin('d'))
    expect(ids(q2.unidades)).toEqual(['u1:a,basura,b', 'u2:c', 'u3:e'])
    expect(q2.unidades[1].caracter).toBe('teorico')
    expect(q2.quitados.map((q) => q.tema.id)).toEqual(['d'])
    const q3 = repartirTemas(q2.unidades, q2.quitados, todos)
    expect(q3.unidades).toEqual(base())
  })

  it('quitas sucesivas y vuelta atrás mantienen el orden original', () => {
    const q1 = repartirTemas(base(), [], sin('a'))
    const q2 = repartirTemas(q1.unidades, q1.quitados, sin('a', 'b'))
    const q3 = repartirTemas(q2.unidades, q2.quitados, sin('b'))
    expect(ids(q3.unidades)).toEqual(['u1:a,basura', 'u2:c,d', 'u3:e'])
    const q4 = repartirTemas(q3.unidades, q3.quitados, todos)
    expect(q4.unidades).toEqual(base())
  })

  it('un id ajeno se ignora', () => {
    const r = repartirTemas(base(), [], [...sin('basura'), 'inventado'])
    expect(ids(r.unidades)).toEqual(['u1:a,b', 'u2:c,d', 'u3:e'])
    expect(JSON.stringify(r)).not.toContain('inventado')
  })

  it('con 0 marcados (o solo ajenos) no hay cambio', () => {
    const quitado = repartirTemas(base(), [], sin('basura'))
    expect(repartirTemas(quitado.unidades, quitado.quitados, [])).toEqual(quitado)
    expect(repartirTemas(base(), [], ['inventado'])).toEqual({ unidades: base(), quitados: [] })
  })

  it('temarioCompleto marca lo quitado', () => {
    const q = repartirTemas(base(), [], sin('basura'))
    const c = temarioCompleto(q.unidades, q.quitados)
    expect(c[0].temas.map((x) => [x.tema.id, x.quitado])).toEqual([['a', false], ['basura', true], ['b', false]])
  })

  it('leerQuitados descarta lo que no tiene la forma y no inventa nada', () => {
    expect(leerQuitados(undefined)).toEqual([])
    expect(leerQuitados([{ tema: { id: 1 } }, null, 'x'])).toEqual([])
    const q = repartirTemas(base(), [], sin('basura')).quitados
    expect(leerQuitados(JSON.parse(JSON.stringify(q)))).toEqual(q)
  })
})
