import { describe, expect, it } from 'vitest'
import { gruposDelTexto, leerQuitados, repartirTemas, sumarTemas, temarioCompleto, type TemaQuitado } from './temas-de-la-materia'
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

describe('CO1 · sumarTemas', () => {
  it('C105 · un tema que está en otra unidad se suma igual y se informa (sin tildes ni mayúsculas, activo o quitado)', () => {
    const u: ProgramUnit[] = [
      { id: 'u1', name: 'Unidad 1', topics: [{ id: 'a', name: 'Límites' }] },
      { id: 'u2', name: 'Unidad 2', topics: [{ id: 'c', name: 'Integrales' }] },
    ]
    const q: TemaQuitado = { tema: { id: 'q', name: 'Series' }, unidad: { id: 'u1', name: 'Unidad 1' }, posUnidad: 0, posTema: 1 }
    const r = sumarTemas(u, [q], [{ unidad: 'u2', temas: ['LIMITES', 'series', 'Integrales', 'Nuevo'] }])
    expect(r).toMatchObject({ ok: true, sumados: 3, yaEstaban: 1 })
    if (!r.ok) return
    expect(r.enOtraUnidad).toEqual([{ tema: 'LIMITES', unidad: 'Unidad 1' }, { tema: 'series', unidad: 'Unidad 1' }])
    expect(r.unidades[1].topics.map((t) => t.name)).toEqual(['Integrales', 'LIMITES', 'series', 'Nuevo'])
  })

  it('C105 · sin coincidencias en otras unidades, enOtraUnidad queda vacío', () => {
    const r = sumarTemas([{ id: 'u1', name: 'U', topics: [{ id: 'a', name: 'X' }] }], [], [{ unidad: 'u1', temas: ['Y'] }])
    expect(r).toMatchObject({ ok: true, enOtraUnidad: [] })
  })

  const tt = (id: string, name: string) => ({ id, name })
  const base = (): ProgramUnit[] => [
    { id: 'u1', name: 'Unidad 1', topics: [tt('a', 'Límites'), tt('b', 'Derivadas')] },
    { id: 'u2', name: 'Unidad 2', topics: [tt('c', 'Integrales')] },
  ]
  const quitado = (id: string, name: string, unidad = 'u1'): TemaQuitado => ({ tema: tt(id, name), unidad: { id: unidad, name: 'Unidad 1' }, posUnidad: 0, posTema: 0 })

  it('3 temas a la unidad 2 quedan al final de esa unidad, en orden', () => {
    const r = sumarTemas(base(), [], [{ unidad: 'u2', temas: ['Series', 'Sucesiones', 'Convergencia'] }])
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.unidades[1].topics.map((t) => t.name)).toEqual(['Integrales', 'Series', 'Sucesiones', 'Convergencia'])
    expect(r.unidades[0].topics).toHaveLength(2)
    expect(r.sumados).toBe(3)
    expect(r.yaEstaban).toBe(0)
  })

  it('una unidad nueva se abre al final, con nombre o «Unidad N»', () => {
    const r = sumarTemas(base(), [], [{ unidad: null, nombre: 'Unidad 4: Series', temas: ['a1', 'a2'] }, { unidad: null, temas: ['z'] }])
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.unidades.map((u) => u.name)).toEqual(['Unidad 1', 'Unidad 2', 'Unidad 4: Series', 'Unidad 4'])
    expect(new Set(r.unidades.map((u) => u.id)).size).toBe(4)
  })

  it('«Límites» contra un «limites» activo y un «LÍMITES» quitado: 0 sumados y 2 que ya estaban', () => {
    const r = sumarTemas(base(), [quitado('q', 'LÍMITES')], [{ unidad: 'u1', temas: ['Límites', 'limites'] }])
    expect(r).toMatchObject({ ok: true, sumados: 0, yaEstaban: 2 })
    const q = sumarTemas(base().map((u) => ({ ...u, topics: u.topics.filter((t) => t.id !== 'a') })), [quitado('q', 'LÍMITES')], [{ unidad: 'u1', temas: ['limites'] }])
    expect(q).toMatchObject({ ok: true, sumados: 0, yaEstaban: 1 })
  })

  it('el mismo tema en otra unidad sí se suma', () => {
    expect(sumarTemas(base(), [], [{ unidad: 'u2', temas: ['Límites'] }])).toMatchObject({ ok: true, sumados: 1, yaEstaban: 0 })
  })

  it('los ids nuevos no chocan con activos ni quitados, ni con un temario de ids salteados', () => {
    const u: ProgramUnit[] = [{ id: 'ad-u-1', name: 'U', topics: [tt('ad-u-1-t-2', 'x'), tt('ad-u-1-t-4', 'y')] }]
    const q = [quitado('ad-u-1-t-3', 'q', 'ad-u-1'), { ...quitado('t1', 'otro', 'ad-u-2'), unidad: { id: 'ad-u-2', name: 'U2' } }]
    const r = sumarTemas(u, q, [{ unidad: 'ad-u-1', temas: ['n1', 'n2', 'n3'] }, { unidad: null, temas: ['m1'] }])
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const ids = [...r.unidades.flatMap((x) => [x.id, ...x.topics.map((t) => t.id)]), ...q.map((x) => x.tema.id)]
    expect(new Set(ids).size).toBe(ids.length)
    expect(r.unidades.map((x) => x.id)).not.toContain('ad-u-2')
  })

  it('501 temas, 31 unidades o un nombre de 301 caracteres dan «tope» y no cambian nada', () => {
    const entrada = base()
    const copia = JSON.stringify(entrada)
    const muchos = Array.from({ length: 497 }, (_, i) => `tema ${i}`)
    expect(sumarTemas(entrada, [], [{ unidad: 'u1', temas: muchos }])).toMatchObject({ ok: true, sumados: 497 })
    expect(sumarTemas(entrada, [], [{ unidad: 'u1', temas: [...muchos, 'uno más'] }])).toEqual({ ok: false, motivo: 'tope' })
    expect(sumarTemas(entrada, [quitado('q', 'x')], [{ unidad: 'u1', temas: Array.from({ length: 497 }, (_, i) => `t${i}`) }])).toEqual({ ok: false, motivo: 'tope' })
    const treinta = Array.from({ length: 30 }, (_, i) => ({ id: `x${i}`, name: `U${i}`, topics: [tt(`t${i}`, `T${i}`)] }))
    expect(sumarTemas(treinta, [], [{ unidad: null, temas: ['n'] }])).toEqual({ ok: false, motivo: 'tope' })
    expect(sumarTemas(entrada, [], [{ unidad: null, nombre: 'n'.repeat(301), temas: ['n'] }])).toEqual({ ok: false, motivo: 'tope' })
    expect(sumarTemas(entrada, [], [{ unidad: 'u1', temas: ['n'.repeat(301)] }])).toEqual({ ok: false, motivo: 'tope' })
    expect(JSON.stringify(entrada)).toBe(copia)
  })

  it('una unidad inexistente y un pedido sin temas', () => {
    expect(sumarTemas(base(), [], [{ unidad: 'nada', temas: ['x'] }])).toEqual({ ok: false, motivo: 'unidad_inexistente' })
    expect(sumarTemas(base(), [], [{ unidad: 'u1', temas: ['  ', ''] }])).toEqual({ ok: false, motivo: 'sin_temas' })
    expect(sumarTemas(base(), [], [])).toEqual({ ok: false, motivo: 'sin_temas' })
  })

  it('no muta la entrada ni toca lo quitado', () => {
    const e = base()
    const q = [quitado('q', 'Z')]
    const antes = JSON.stringify([e, q])
    sumarTemas(e, q, [{ unidad: 'u1', temas: ['nuevo'] }, { unidad: null, temas: ['otro'] }])
    expect(JSON.stringify([e, q])).toBe(antes)
  })
})

describe('CO1 · gruposDelTexto', () => {
  it('sin encabezados, todo cae en la unidad elegida', () => {
    expect(gruposDelTexto('Series\nSucesiones', 'u2', '').grupos).toEqual([{ unidad: 'u2', temas: ['Series', 'Sucesiones'] }])
  })
  it('lo de antes del encabezado cae en la elegida y cada encabezado abre una unidad', () => {
    const g = gruposDelTexto('Series\nUnidad 3: Integrales\nPartes\nSustitución', 'u2', '').grupos
    expect(g).toEqual([
      { unidad: 'u2', temas: ['Series'] },
      { unidad: null, nombre: 'Unidad 3: Integrales', temas: ['Partes', 'Sustitución'] },
    ])
  })
  it('si el texto empieza con un encabezado no hay grupo para la elegida, aunque se llame «Unidad 1»', () => {
    expect(gruposDelTexto('Unidad 1\nA\nB', 'u2', '').grupos).toEqual([{ unidad: null, nombre: 'Unidad 1', temas: ['A', 'B'] }])
  })
  it('un encabezado escrito «Zz9Marca:» es una unidad más, no se pierde ni se confunde con la marca', () => {
    expect(gruposDelTexto('Zz9Marca:\nA\nB', 'u2', '').grupos).toEqual([{ unidad: null, nombre: 'Zz9Marca', temas: ['A', 'B'] }])
    expect(gruposDelTexto('Series\nZz9Marca:\nA', 'u2', '').grupos).toEqual([
      { unidad: 'u2', temas: ['Series'] },
      { unidad: null, nombre: 'Zz9Marca', temas: ['A'] },
    ])
  })
  it('en el borde de 30 unidades: 29 encabezados detrás de lo de antes dan 30 grupos y ninguno se pierde', () => {
    const enc = (n: number) => Array.from({ length: n }, (_, i) => `Unidad ${i + 1}: Tema\nT${i + 1}`).join('\n')
    const g = gruposDelTexto(`Previo\n${enc(29)}`, 'u2', '').grupos
    expect(g).toHaveLength(30)
    expect(g[0]).toEqual({ unidad: 'u2', temas: ['Previo'] })
    expect(g[29].temas).toEqual(['T29'])
    const h = gruposDelTexto(enc(30), 'u2', '').grupos
    expect(h).toHaveLength(30)
    expect(h[29].temas).toEqual(['T30'])
  })
  it('con «Una unidad nueva» el nombre escrito va al primer grupo', () => {
    expect(gruposDelTexto('A', null, ' Extra ').grupos).toEqual([{ unidad: null, nombre: 'Extra', temas: ['A'] }])
  })
  it('sin temas legibles no hay grupos y la lectura trae el motivo', () => {
    const r = gruposDelTexto('Unidad 1', 'u2', '')
    expect(r.grupos).toEqual([])
    expect(r.lectura.soloUnidades).toBe(true)
  })
})
