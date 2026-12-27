import { describe, expect, it } from 'vitest'
import {
  armarCarreras,
  filtrarCarreras,
  loQueVeElPortal,
  normalizarCarreras,
  portalGlobalActivo,
  slugDeInstitutoValido,
  sugerirSlugDeInstituto,
  type ProgramaDelPortal,
} from '@/lib/portal-institucion'

const p = (slug: string, nombre: string, carrera: string, anio: number | null): ProgramaDelPortal => ({ slug, nombre, carrera, anio, unidades: 3, temas: 9 })

describe('BV1 · portal del instituto (puro)', () => {
  it('la llave global solo con «1»', () => {
    expect(portalGlobalActivo({})).toBe(false)
    expect(portalGlobalActivo({ MAESTRIA_PORTAL_INSTITUCION: 'true' })).toBe(false)
    expect(portalGlobalActivo({ MAESTRIA_PORTAL_INSTITUCION: '1' })).toBe(true)
  })

  it('valida el slug del instituto', () => {
    expect(slugDeInstitutoValido('instituto-demo')).toBe(true)
    expect(slugDeInstitutoValido('isfd12')).toBe(true)
    for (const malo of ['ab', '-demo', 'demo-', 'de--mo', 'Demo', 'demo_1', 'demo 1', 'x'.repeat(41), 3, null]) {
      expect(slugDeInstitutoValido(malo)).toBe(false)
    }
  })

  it('sugiere un slug sin tildes ni signos', () => {
    expect(sugerirSlugDeInstituto('Instituto Demo N.º 3')).toBe('instituto-demo-n-3')
    expect(sugerirSlugDeInstituto('  Profesorado de Educación Física ')).toBe('profesorado-de-educacion-fisica')
    expect(slugDeInstitutoValido(sugerirSlugDeInstituto('Instituto Superior Ficticio'))).toBe(true)
  })

  it('normaliza el orden de carreras: recorta, saca vacíos y repetidos', () => {
    expect(normalizarCarreras([' Profesorado de Matemática ', '', 'profesorado de matemática', 'Tecnicatura', 3])).toEqual([
      'Profesorado de Matemática',
      'Tecnicatura',
    ])
    expect(normalizarCarreras('no')).toEqual([])
  })

  it('agrupa carreras → años → materias, con el orden pedido y lo sin carrera al final', () => {
    const programas = [
      p('mat1', 'Matemática I', 'Profesorado B', 1),
      p('his2', 'Historia II', 'Profesorado A', 2),
      p('soc1', 'Sociología', 'Profesorado A', 1),
      p('ant1', 'Antropología', 'Profesorado A', 1),
      p('sin1', 'Taller suelto', '', null),
      p('cre1', 'Lengua', 'Profesorado C', null),
      p('alg2', 'Álgebra', 'Profesorado C', 2),
    ]
    const carreras = armarCarreras(programas, ['profesorado b'])
    expect(carreras.map((c) => c.nombre)).toEqual(['Profesorado B', 'Profesorado A', 'Profesorado C', ''])
    const a = carreras[1]
    expect(a.anios.map((x) => x.anio)).toEqual([1, 2])
    expect(a.anios[0].materias.map((m) => m.nombre)).toEqual(['Antropología', 'Sociología'])
    expect(carreras[2].anios.map((x) => x.anio)).toEqual([2, null])
  })

  it('el buscador filtra por materia o por carrera, sin tildes', () => {
    const carreras = armarCarreras([p('mat1', 'Matemática I', 'Profesorado de Primaria', 1), p('soc1', 'Sociología', 'Profesorado de Historia', 1)])
    expect(filtrarCarreras(carreras, 'matematica').flatMap((c) => c.anios.flatMap((a) => a.materias.map((m) => m.slug)))).toEqual(['mat1'])
    expect(filtrarCarreras(carreras, 'HISTORIA').map((c) => c.nombre)).toEqual(['Profesorado de Historia'])
    expect(filtrarCarreras(carreras, 'zzz')).toEqual([])
    expect(filtrarCarreras(carreras, '  ')).toHaveLength(2)
  })
})

describe('L19-c · loQueVeElPortal', () => {
  const programas = [
    { id: 1, clave: 'uno', nombre: 'Uno', anio: 1, estado: 'publicado' as const },
    { id: 2, clave: 'dos', nombre: 'Dos', anio: null, estado: 'publicado' as const },
    { id: 3, clave: '3', nombre: 'Tres', anio: 1, estado: 'borrador' as const },
    { id: 4, clave: 'cuatro', nombre: 'Cuatro', anio: null, estado: 'archivado' as const },
    { id: 5, clave: 'cinco', nombre: 'Cinco', anio: null, estado: 'publicado' as const },
  ]

  it('2 publicados y uno de ellos sin año', () => {
    expect(loQueVeElPortal({ programas, asignados: [1, 2] })).toMatchObject({ visibles: 2, noSeVen: 0, otrasMaterias: 1 })
  })
  it('un borrador y un archivado no se ven (ni cuentan en «Otras»)', () => {
    expect(loQueVeElPortal({ programas, asignados: [3, 4] })).toMatchObject({ visibles: 0, noSeVen: 2, otrasMaterias: 0 })
  })
  it('L20-c · nombra las que no se ven y las que caen en «Otras materias», solo con clave y nombre', () => {
    const r = loQueVeElPortal({ programas, asignados: [1, 2, 3, 4] })
    expect(r.noSeVenProgramas).toEqual([{ clave: '3', nombre: 'Tres' }, { clave: 'cuatro', nombre: 'Cuatro' }])
    expect(r.otrasProgramas).toEqual([{ clave: 'dos', nombre: 'Dos' }])
  })
  it('lo que no está asignado no cuenta, y un id que no existe tampoco', () => {
    expect(loQueVeElPortal({ programas, asignados: [1, 99] })).toMatchObject({ visibles: 1, noSeVen: 0, otrasMaterias: 0 })
    expect(loQueVeElPortal({ programas, asignados: [] })).toMatchObject({ visibles: 0, noSeVen: 0, otrasMaterias: 0 })
  })
})
