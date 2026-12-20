import { describe, expect, it } from 'vitest'
import {
  aNivelTP,
  consignasDelPedido,
  consignasValidas,
  correccionesValidas,
  limpiarTemas,
  porTemaDelTP,
  puntosDelNivel,
  revisarRespuestas,
  temasParaLasConsignas,
  contenidoFirmado,
  criterioDelTipo,
  tipoDeTrabajoDelPedido,
  tipoDeTrabajoSugerido,
  sinTripleComilla,
  vigente,
  VIGENCIA_DE_LA_FIRMA_MS,
  VIGENCIA_SIN_REVOCAR_MS,
  type Consigna,
} from './trabajo-practico'
import { estadoPorTema } from './autodidacta'

const cruda = (tema: string, extra: object = {}) => ({
  tema,
  tipo: 'justificar',
  enunciado: 'Justificá por qué conviene usar material concreto al introducir las fracciones.',
  guia: 'Debe nombrar la representación y dar un ejemplo.',
  criterios: ['Justifica con un argumento didáctico', 'Da un ejemplo'],
  ...extra,
})
const consigna = (id: string, tema = 'Fracciones'): Consigna => ({ id, tema, tipo: 'explicar', enunciado: 'Explicá qué es una fracción equivalente.', guia: '', criterios: ['a b c', 'd e f'] })

describe('niveles y peso (BI3)', () => {
  it('mapea los niveles de la respuesta larga', () => {
    expect([aNivelTP('logrado'), aNivelTP('parcial'), aNivelTP('no_logrado')]).toEqual(['logrado', 'en_proceso', 'inicial'])
  })
  it('cada consigna vale 2 respuestas: 2/2, 1/2, 0/2', () => {
    expect(puntosDelNivel('logrado')).toEqual({ correctas: 2, total: 2 })
    expect(puntosDelNivel('en_proceso')).toEqual({ correctas: 1, total: 2 })
    expect(puntosDelNivel('inicial')).toEqual({ correctas: 0, total: 2 })
  })
  it('suma las consignas del mismo tema, sin importar tildes ni mayúsculas', () => {
    const r = porTemaDelTP([
      { tema: 'Fracciones', nivel: 'logrado' },
      { tema: 'fracciónes'.replace('ó', 'o'), nivel: 'inicial' },
      { tema: 'Proporcionalidad', nivel: 'en_proceso' },
    ])
    expect(r).toEqual([
      { tema: 'Fracciones', correctas: 2, total: 4 },
      { tema: 'Proporcionalidad', correctas: 1, total: 2 },
    ])
  })
  it('alimenta el estado del tema: un Logrado lo deja sabido, un En proceso a reforzar', () => {
    const [a, b] = estadoPorTema(['A', 'B'], [{ por_tema: porTemaDelTP([{ tema: 'A', nivel: 'logrado' }, { tema: 'B', nivel: 'en_proceso' }]) }])
    expect(a.estado).toBe('sabido')
    expect(b.estado).toBe('reforzar')
  })
})

describe('temas y consignas', () => {
  it('limpia temas', () => {
    expect(limpiarTemas([' A ', 'a', '', 5, 'B'])).toEqual(['A', '5', 'B'])
    expect(limpiarTemas('x')).toEqual([])
  })
  it('un tema da 2 consignas; hasta 4 temas, uno cada uno; más, repartidos', () => {
    expect(temasParaLasConsignas(['A'])).toEqual(['A', 'A'])
    expect(temasParaLasConsignas(['A', 'B', 'C'])).toEqual(['A', 'B', 'C'])
    expect(temasParaLasConsignas(['1', '2', '3', '4', '5', '6', '7', '8'])).toEqual(['1', '3', '5', '7'])
    expect(temasParaLasConsignas([])).toEqual([])
  })
  it('valida lo que generó la IA: tema permitido, enunciado y criterios', () => {
    const r = consignasValidas([cruda('fracciones'), cruda('Otro tema'), cruda('Fracciones', { criterios: ['uno solo'] }), cruda('Fracciones')], ['Fracciones'])
    expect(r?.map((c) => [c.id, c.tema])).toEqual([['c1', 'Fracciones'], ['c2', 'Fracciones']])
  })
  it('con menos de 2 válidas, null', () => {
    expect(consignasValidas([cruda('Fracciones')], ['Fracciones'])).toBeNull()
    expect(consignasValidas('x', ['Fracciones'])).toBeNull()
  })
  it('las consignas que vuelven del navegador se revalidan contra el programa y conservan el id', () => {
    const ok = consignasDelPedido([{ ...cruda('Fracciones'), id: 'a' }, { ...cruda('Fracciones'), id: 'b' }], ['Fracciones'])
    expect(ok?.map((c) => c.id)).toEqual(['a', 'b'])
    expect(consignasDelPedido([{ ...cruda('Inventado'), id: 'a' }, { ...cruda('Fracciones'), id: 'b' }], ['Fracciones'])).toBeNull()
    expect(consignasDelPedido([{ ...cruda('Fracciones'), id: 'a' }, { ...cruda('Fracciones'), id: 'a' }], ['Fracciones'])).toBeNull()
  })
})

describe('largo de las respuestas', () => {
  const cs = [consigna('c1'), consigna('c2')]
  const texto = 'Una fracción equivalente representa la misma cantidad con otros números.'
  it('acepta una respuesta por consigna', () => {
    const r = revisarRespuestas(cs, [{ consignaId: 'c1', texto }, { consignaId: 'c2', texto: `  ${texto}  ` }])
    expect(r.problema).toBeNull()
    expect(r.respuestas?.[1].texto).toBe(texto)
  })
  it('rechaza las que faltan, las cortas y las largas', () => {
    expect(revisarRespuestas(cs, [{ consignaId: 'c1', texto }])).toMatchObject({ problema: 'faltan', consignaId: 'c2' })
    expect(revisarRespuestas(cs, [{ consignaId: 'c1', texto }, { consignaId: 'c2', texto: 'no sé' }])).toMatchObject({ problema: 'corta', consignaId: 'c2' })
    expect(revisarRespuestas(cs, [{ consignaId: 'c1', texto: 'a'.repeat(6001) }, { consignaId: 'c2', texto }])).toMatchObject({ problema: 'larga', consignaId: 'c1' })
    expect(revisarRespuestas(cs, 'x')).toMatchObject({ problema: 'faltan' })
  })
})

describe('correcciones', () => {
  const cs = [consigna('c1'), consigna('c2', 'Proporcionalidad')]
  it('una por consigna, en orden, con nivel válido', () => {
    const r = correccionesValidas([{ nivel: 'logrado', bien: 'b', falto: 'f', sugerencia: 's' }, { nivel: 'inicial', bien: '', falto: 'f', sugerencia: 's' }], cs)
    expect(r?.map((c) => [c.consignaId, c.tema, c.nivel])).toEqual([['c1', 'Fracciones', 'logrado'], ['c2', 'Proporcionalidad', 'inicial']])
  })
  it('null si falta alguna o el nivel no existe', () => {
    expect(correccionesValidas([{ nivel: 'logrado' }], cs)).toBeNull()
    expect(correccionesValidas([{ nivel: 'logrado' }, { nivel: 'parcial' }], cs)).toBeNull()
  })
})

describe('firma y prompt', () => {
  it('el contenido firmado no depende del orden de las claves y cambia con la consigna', () => {
    const a = consigna('c1')
    expect(contenidoFirmado('u', 1, [a], 5)).toBe(contenidoFirmado('u', 1, [{ ...a }], 5))
    expect(contenidoFirmado('u', 1, [a], 5)).not.toBe(contenidoFirmado('u', 1, [{ ...a, enunciado: 'otra' }], 5))
    expect(contenidoFirmado('u', 1, [a], 5)).not.toBe(contenidoFirmado('v', 1, [a], 5))
  })
  it('vigente: menos de 7 días, y no del futuro (CQ3)', () => {
    const ahora = 1_000_000_000_000
    const hora = 3600_000
    expect(vigente(ahora - hora, ahora)).toBe(true)
    expect(vigente(ahora - (6 * 24 + 23) * hora, ahora)).toBe(true)
    expect(vigente(ahora - (7 * 24 * hora + 60_000), ahora)).toBe(false)
    expect(vigente(ahora - 25 * hora, ahora)).toBe(true)
    expect(VIGENCIA_DE_LA_FIRMA_MS).toBe(7 * 24 * hora)
    expect(VIGENCIA_SIN_REVOCAR_MS).toBe(24 * hora)
    expect(vigente(ahora - 25 * hora, ahora, VIGENCIA_SIN_REVOCAR_MS)).toBe(false)
    expect(vigente(ahora - 23 * hora, ahora, VIGENCIA_SIN_REVOCAR_MS)).toBe(true)
    expect(vigente(ahora + 61_000, ahora)).toBe(false)
    expect(vigente(ahora + 30_000, ahora)).toBe(true)
    expect(vigente(ahora + 3600_000, ahora)).toBe(false)
    expect(vigente('x', ahora)).toBe(false)
  })
  it('neutraliza los triples de comillas', () => {
    expect(sinTripleComilla('a """ b """"" c')).not.toContain('"""')
  })
})

describe('BK2 · tipos de trabajo', () => {
  it('el tipo del pedido: uno conocido o el de siempre', () => {
    expect(tipoDeTrabajoDelPedido('procedimiento')).toBe('procedimiento')
    expect(tipoDeTrabajoDelPedido('otro')).toBe('variado')
    expect(tipoDeTrabajoDelPedido(undefined)).toBe('variado')
  })

  it('se sugiere por el área: Matemática y Física procedimiento, Historia y Lengua comentario, educación caso, el resto variado', () => {
    expect(tipoDeTrabajoSugerido('matematica')).toBe('procedimiento')
    expect(tipoDeTrabajoSugerido('fisica')).toBe('procedimiento')
    expect(tipoDeTrabajoSugerido('sociales')).toBe('comentario')
    expect(tipoDeTrabajoSugerido('lengua')).toBe('comentario')
    expect(tipoDeTrabajoSugerido('educacion')).toBe('caso')
    expect(tipoDeTrabajoSugerido('derecho')).toBe('variado')
    expect(tipoDeTrabajoSugerido(null)).toBe('variado')
  })

  const cruda = (tipo: string, enunciado = 'Planificá una actividad de una clase sobre fracciones para 4.º grado.') => ({ tema: 'Fracciones', tipo, enunciado, guia: 'g', criterios: ['Propósito claro', 'Secuencia de momentos'] })

  it('los tipos nuevos son válidos y un tipo forzado manda sobre lo que diga la IA', () => {
    expect(consignasValidas([cruda('planificacion'), cruda('procedimiento')], ['Fracciones'])?.map((c) => c.tipo)).toEqual(['planificacion', 'procedimiento'])
    expect(consignasValidas([cruda('explicar'), cruda('caso')], ['Fracciones'], 'comentario')?.map((c) => c.tipo)).toEqual(['comentario', 'comentario'])
  })

  it('el comentario admite un enunciado más largo (lleva el fragmento) y los demás se recortan a 1200', () => {
    const largo = 'a'.repeat(1500)
    expect(consignasValidas([cruda('comentario', largo), cruda('comentario', largo)], ['Fracciones'])?.[0].enunciado).toHaveLength(1500)
    expect(consignasValidas([cruda('explicar', largo), cruda('explicar', largo)], ['Fracciones'])?.[0].enunciado).toHaveLength(1200)
  })

  it('la firma cubre el tipo de la consigna: cambiarlo cambia lo firmado', () => {
    const c = consignasValidas([cruda('procedimiento'), cruda('procedimiento')], ['Fracciones'])!
    const otro = c.map((x) => ({ ...x, tipo: 'explicar' as const }))
    expect(contenidoFirmado('u', 1, c, 5)).not.toBe(contenidoFirmado('u', 1, otro, 5))
  })

  it('el criterio extra de la corrección: el procedimiento se mira, el variado no agrega nada', () => {
    expect(criterioDelTipo('procedimiento')).toMatch(/PROCEDIMIENTO/)
    expect(criterioDelTipo('comentario')).toMatch(/fragmento/)
    expect(criterioDelTipo('explicar')).toBe('')
  })
})
