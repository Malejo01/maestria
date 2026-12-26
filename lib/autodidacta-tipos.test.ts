import { describe, expect, it } from 'vitest'
import { AREA_IDS, perfilDeArea, tiposPermitidos } from './areas'
import { questionTypesFromMix } from './question-mix'
import { numericaDisponible, tiposPorDefectoDeLaMateria } from './autodidacta-tipos'

describe('L9-4a · los tipos por defecto, sin lib/areas, dicen lo mismo que los perfiles', () => {
  it.each([...AREA_IDS, 'inventada', null, undefined])('área %s', (area) => {
    const perfil = perfilDeArea(area as Parameters<typeof perfilDeArea>[0])
    expect(tiposPorDefectoDeLaMateria(area)).toEqual(tiposPermitidos(questionTypesFromMix(perfil.mezclaPorModo.practico), [perfil.caracter]))
  })

  it.each([...AREA_IDS])('área %s: una unidad sin carácter vale lo que el área', (area) => {
    expect(numericaDisponible(area, [{}])).toBe(perfilDeArea(area).caracter === 'cuantitativo')
  })
})
