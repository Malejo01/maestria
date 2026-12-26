import { describe, expect, it } from 'vitest'
import { alcanceDelPase, esAlcanceDeTodas, ofertasDelInstituto, precioDelPase, tipoDeTurnoDelAlcance } from './pases-del-instituto'

/** COM4c · Los tres pases del instituto, puro. Montos inventados (1000, 2000, 3000), nunca los de Mauro. */
const ENV = {
  MAESTRIA_PRECIO_PASE_MESA_MATERIA: '1000',
  MAESTRIA_PRECIO_PASE_MESA_TODAS: '2000',
  MAESTRIA_PRECIO_PASE_CUATRIMESTRAL: '3000',
}
const CALENDARIO = [
  { tipo: 'mesa', nombre: 'Mesa de marzo', desde: '2027-03-01', hasta: '2027-03-12' },
  { tipo: 'cuatrimestre', nombre: 'Primer cuatrimestre', desde: '2027-03-15', hasta: '2027-07-02' },
  { tipo: 'mesa', nombre: 'Mesa de julio', desde: '2027-07-05', hasta: '2027-07-30' },
] as const
const HOY = new Date('2027-03-20T15:00:00Z')
const base = { env: ENV, calendario: CALENDARIO, hoy: HOY, piloto: false, paseVigente: false }

describe('COM4c · el alcance y el precio', () => {
  it('alcanceDelPase solo acepta los tres', () => {
    expect(alcanceDelPase('mesa_materia')).toBe('mesa_materia')
    expect(alcanceDelPase('mesa_todas')).toBe('mesa_todas')
    expect(alcanceDelPase('cuatrimestral')).toBe('cuatrimestral')
    expect(alcanceDelPase('anual')).toBeNull()
    expect(alcanceDelPase(undefined)).toBeNull()
    expect(alcanceDelPase(['mesa_todas'])).toBeNull()
  })

  it('cada alcance lee su variable; sin la variable, null', () => {
    expect(precioDelPase('mesa_materia', ENV)).toBe(1000)
    expect(precioDelPase('mesa_todas', ENV)).toBe(2000)
    expect(precioDelPase('cuatrimestral', ENV)).toBe(3000)
    expect(precioDelPase('cuatrimestral', { ...ENV, MAESTRIA_PRECIO_PASE_CUATRIMESTRAL: '' })).toBeNull()
    expect(precioDelPase('mesa_todas', { ...ENV, MAESTRIA_PRECIO_PASE_MESA_TODAS: 'mucho' })).toBeNull()
    expect(precioDelPase('mesa_materia', {})).toBeNull()
  })

  it('los de todas las materias se distinguen del de una', () => {
    expect(esAlcanceDeTodas('mesa_materia')).toBe(false)
    expect(esAlcanceDeTodas('mesa_todas')).toBe(true)
    expect(esAlcanceDeTodas('cuatrimestral')).toBe(true)
    expect(tipoDeTurnoDelAlcance('mesa_materia')).toBe('mesa')
    expect(tipoDeTurnoDelAlcance('mesa_todas')).toBe('mesa')
    expect(tipoDeTurnoDelAlcance('cuatrimestral')).toBe('cuatrimestre')
  })
})

describe('COM4c · ofertasDelInstituto', () => {
  it('con los tres precios y el calendario: los tres, con su hasta y su turno', () => {
    const o = ofertasDelInstituto({ ...base, descuentoInstituto: null })
    expect(o.map((x) => x.alcance)).toEqual(['mesa_materia', 'mesa_todas', 'cuatrimestral'])
    // El 20/3 no hay mesa en curso: la que viene es la de julio; el cuatrimestre sí está en curso.
    expect(o.map((x) => [x.turno, x.hasta])).toEqual([
      ['Mesa de julio', '2027-07-30'],
      ['Mesa de julio', '2027-07-30'],
      ['Primer cuatrimestre', '2027-07-02'],
    ])
    expect(o.map((x) => [x.montoLista, x.monto])).toEqual([[1000, 1000], [2000, 2000], [3000, 3000]])
  })

  it('con el beneficio del instituto: el monto lleva el descuento y la lista queda', () => {
    const o = ofertasDelInstituto({ ...base, descuentoInstituto: 25 })
    expect(o.map((x) => [x.montoLista, x.monto, x.descuentoInstituto])).toEqual([[1000, 800, 25], [2000, 1500, 25], [3000, 2300, 25]])
  })

  it('sin la variable del cuatrimestral: dos', () => {
    const o = ofertasDelInstituto({ ...base, env: { ...ENV, MAESTRIA_PRECIO_PASE_CUATRIMESTRAL: '' } })
    expect(o.map((x) => x.alcance)).toEqual(['mesa_materia', 'mesa_todas'])
  })

  it('sin cuatrimestre en el calendario: dos', () => {
    const o = ofertasDelInstituto({ ...base, calendario: CALENDARIO.filter((t) => t.tipo === 'mesa') })
    expect(o.map((x) => x.alcance)).toEqual(['mesa_materia', 'mesa_todas'])
  })

  it('sin mesa que venga: solo el cuatrimestral', () => {
    const o = ofertasDelInstituto({ ...base, calendario: CALENDARIO.filter((t) => t.tipo === 'cuatrimestre') })
    expect(o.map((x) => x.alcance)).toEqual(['cuatrimestral'])
  })

  it('con el piloto, ninguno; con un pase vigente, ninguno; con el calendario vacío, ninguno', () => {
    expect(ofertasDelInstituto({ ...base, piloto: true })).toEqual([])
    expect(ofertasDelInstituto({ ...base, paseVigente: true })).toEqual([])
    expect(ofertasDelInstituto({ ...base, calendario: [] })).toEqual([])
  })

  it('sin ningún precio, ninguno', () => {
    expect(ofertasDelInstituto({ ...base, env: {} })).toEqual([])
  })

  it('el día que termina la mesa todavía es de la mesa', () => {
    const o = ofertasDelInstituto({ ...base, hoy: new Date('2027-03-12T23:30:00-03:00') })
    expect(o[0]).toMatchObject({ alcance: 'mesa_materia', turno: 'Mesa de marzo', hasta: '2027-03-12' })
  })
})
