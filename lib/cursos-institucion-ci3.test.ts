import { describe, expect, it } from 'vitest'
import { DIAS_DE_LA_SUGERENCIA, idsDeLosNombres, MAX_TEMAS_SUGERIDOS, resolverTemasSugeridos, sugerenciaVencida, sugerenciaVencidaSinTemas, sugerenciaVigente, temasSugeridosEnLaMateria, unidadesParaSugerir, venceLaSugerencia } from '@/lib/cursos-institucion'

const TEMARIO = [
  { id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Límites' }, { id: 't2', name: 'Derivadas' }] },
  { name: 'Unidad 2', topics: [{ name: 'Integrales' }, { id: 't4', name: 'Series' }, { id: 't5', name: 'Sucesiones' }] },
]

describe('CI3 · las constantes', () => {
  it('hasta 3 temas, 7 días', () => {
    expect(MAX_TEMAS_SUGERIDOS).toBe(3)
    expect(DIAS_DE_LA_SUGERENCIA).toBe(7)
  })
})

describe('CI3 · unidadesParaSugerir', () => {
  it('conserva el orden y rellena el id que falta como la materia de la alumna', () => {
    const u = unidadesParaSugerir(TEMARIO)
    expect(u.map((x) => x.nombre)).toEqual(['Unidad 1', 'Unidad 2'])
    expect(u[1].temas[0]).toEqual({ id: 'ad-u-2-t-1', nombre: 'Integrales' })
  })
  it('un temario roto no rompe', () => {
    expect(unidadesParaSugerir(null)).toEqual([])
    expect(unidadesParaSugerir([{ topics: 5 }, null])).toEqual([{ nombre: '', temas: [] }, { nombre: '', temas: [] }])
  })
})

describe('CI3 · resolverTemasSugeridos: los nombres salen del temario', () => {
  it('ids a nombres, en el orden pedido', () => {
    expect(resolverTemasSugeridos(TEMARIO, ['t2', 'ad-u-2-t-1'])).toEqual([{ id: 't2', nombre: 'Derivadas' }, { id: 'ad-u-2-t-1', nombre: 'Integrales' }])
  })
  it.each([[[]], [['t1', 't2', 't4', 't5']], [['t1', 't1']], [['nope']], [[3]], [['t1', null]]])('%j: null', (ids) => {
    expect(resolverTemasSugeridos(TEMARIO, ids as unknown[])).toBeNull()
  })
  it('un nombre inventado no sirve: solo valen los ids del temario', () => {
    expect(resolverTemasSugeridos(TEMARIO, ['Hackeado'])).toBeNull()
  })
  it('3 está bien', () => {
    expect(resolverTemasSugeridos(TEMARIO, ['t1', 't2', 't4'])).toHaveLength(3)
  })
})

describe('CI3 · idsDeLosNombres (precarga con «Temas para reforzar»)', () => {
  it('por nombre exacto, hasta 3, sin repetir', () => {
    expect(idsDeLosNombres(TEMARIO, ['Series', 'Nada', 'Límites', 'Series', 'Derivadas', 'Integrales'])).toEqual(['t4', 't1', 't2'])
  })
})

describe('CI3 · sugerenciaVigente: vence a los 7 días', () => {
  const desde = new Date('2026-12-20T15:00:00.000Z')
  const guardada = { temas: [{ id: 't1', nombre: 'Límites' }, { id: 't2', nombre: 'Derivadas' }] }
  it('vence 7 días después', () => {
    expect(venceLaSugerencia(desde).toISOString()).toBe('2026-12-27T15:00:00.000Z')
  })
  it('vigente hasta el último minuto', () => {
    expect(sugerenciaVigente(guardada, desde, new Date('2026-12-27T14:59:00.000Z'))).toEqual({ temas: ['Límites', 'Derivadas'], hasta: '2026-12-27T15:00:00.000Z' })
  })
  it('a los 7 días y 1 minuto ya no está', () => {
    expect(sugerenciaVigente(guardada, desde, new Date('2026-12-27T15:01:00.000Z'))).toBeNull()
    expect(sugerenciaVigente(guardada, desde, new Date('2026-12-27T15:00:00.000Z'))).toBeNull()
  })
  it('sin fecha, sin temas o mal formada: null', () => {
    expect(sugerenciaVigente(guardada, null, desde)).toBeNull()
    expect(sugerenciaVigente(null, desde, desde)).toBeNull()
    expect(sugerenciaVigente({ temas: [] }, desde, desde)).toBeNull()
    expect(sugerenciaVigente({ temas: 'x' }, desde, desde)).toBeNull()
    expect(sugerenciaVigente(guardada, 'no es fecha', desde)).toBeNull()
  })
})

describe('CI3 · temasSugeridosEnLaMateria: el cruce con la alumna por nombre normalizado', () => {
  const suyas = [{ name: 'Unidad 1', topics: [{ name: 'Limites' }, { name: 'Derivadas.' }] }, { name: 'Unidad 2', topics: [{ name: 'Series' }] }]
  it('con otra tilde o signos, es el mismo tema, y se devuelve el nombre de SU materia', () => {
    expect(temasSugeridosEnLaMateria(['Límites', 'derivadas'], suyas)).toEqual(['Limites', 'Derivadas.'])
  })
  it('un tema que no está en su materia se descarta', () => {
    expect(temasSugeridosEnLaMateria(['Límites', 'Integrales'], suyas)).toEqual(['Limites'])
  })
  it('ninguno: null', () => {
    expect(temasSugeridosEnLaMateria(['Integrales'], suyas)).toBeNull()
    expect(temasSugeridosEnLaMateria(['Integrales'], null)).toBeNull()
  })
})

describe('CO2 · sugerenciaVencida', () => {
  const guardada = { temas: [{ id: 't1', nombre: 'Límites' }, { id: 't2', nombre: 'Derivadas' }] }
  const desde = '2026-12-20T15:00:00.000Z'
  const MIN = 60_000
  const siete = new Date(desde).getTime() + 7 * 24 * 60 * MIN

  it('a los 7 días y 1 minuto trae temas, ids y la fecha en que venció', () => {
    expect(sugerenciaVencida(guardada, desde, new Date(siete + MIN), TEMARIO)).toEqual({ temas: ['Límites', 'Derivadas'], ids: ['t1', 't2'], vencioEl: '2026-12-27T15:00:00.000Z' })
  })
  it('con 6 días sigue vigente: null', () => {
    expect(sugerenciaVencida(guardada, desde, new Date(siete - 24 * 60 * MIN), TEMARIO)).toBeNull()
    expect(sugerenciaVencida(guardada, desde, new Date(siete - MIN), TEMARIO)).toBeNull()
  })
  it('un tema que ya no está en el temario sale de ids y de temas', () => {
    const r = sugerenciaVencida({ temas: [{ id: 't1', nombre: 'Límites' }, { id: 'borrado', nombre: 'X' }] }, desde, new Date(siete + MIN), TEMARIO)
    expect(r).toEqual({ temas: ['Límites'], ids: ['t1'], vencioEl: '2026-12-27T15:00:00.000Z' })
  })
  it('si no queda ninguno: null', () => {
    expect(sugerenciaVencida({ temas: [{ id: 'borrado', nombre: 'X' }] }, desde, new Date(siete + MIN), TEMARIO)).toBeNull()
    expect(sugerenciaVencida(guardada, desde, new Date(siete + MIN), [])).toBeNull()
  })
  it('lo mal formado: null', () => {
    const despues = new Date(siete + MIN)
    for (const crudo of [null, undefined, 5, 'x', {}, { temas: 'a' }, { temas: [] }, { temas: [null, { id: 3, nombre: 'a' }, { nombre: 'Sin id' }] }]) expect(sugerenciaVencida(crudo, desde, despues, TEMARIO)).toBeNull()
    expect(sugerenciaVencida(guardada, null, despues, TEMARIO)).toBeNull()
    expect(sugerenciaVencida(guardada, 'no es fecha', despues, TEMARIO)).toBeNull()
  })
  it('hasta 3 temas, sin repetir', () => {
    const cuatro = { temas: [{ id: 't1', nombre: 'a' }, { id: 't1', nombre: 'a' }, { id: 't2', nombre: 'b' }, { id: 't4', nombre: 'c' }, { id: 't5', nombre: 'd' }] }
    expect(sugerenciaVencida(cuatro, desde, new Date(siete + MIN), TEMARIO)?.ids).toEqual(['t1', 't2', 't4'])
  })
  it('no muta la entrada', () => {
    const copia = JSON.stringify([guardada, TEMARIO])
    sugerenciaVencida(guardada, desde, new Date(siete + MIN), TEMARIO)
    expect(JSON.stringify([guardada, TEMARIO])).toBe(copia)
  })
})

describe('CO6b · sugerenciaVencidaSinTemas', () => {
  const desde = '2026-12-20T15:00:00.000Z'
  const despues = new Date(new Date(desde).getTime() + 8 * 24 * 60 * 60 * 1000)
  it('venció y ningún tema sigue en el programa: true', () => {
    expect(sugerenciaVencidaSinTemas({ temas: [{ id: 'borrado', nombre: 'X' }] }, desde, despues, [])).toBe(true)
  })
  it('si alguno sigue, o no venció, o no había nada: false', () => {
    expect(sugerenciaVencidaSinTemas({ temas: [{ id: 'borrado', nombre: 'X' }] }, desde, new Date(desde), [])).toBe(false)
    expect(sugerenciaVencidaSinTemas(null, desde, despues, [])).toBe(false)
    expect(sugerenciaVencidaSinTemas({ temas: [] }, desde, despues, [])).toBe(false)
  })
})
