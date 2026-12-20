import { describe, expect, it } from 'vitest'
import {
  armarBorradorDelTP,
  borradorDelTPVigente,
  cargarBorradorDelTP,
  claveDelTP,
  descartarBorradorDelTP,
  guardarBorradorDelTP,
  leerBorradorDelTP,
  resumenDelTP,
} from './borrador-del-trabajo-practico'
import { MINIMO_RESPUESTA, VIGENCIA_DE_LA_FIRMA_MS, type Consigna } from './trabajo-practico'

const consigna = (id: string): Consigna => ({ id, tema: 'Fracciones', tipo: 'explicar', enunciado: `Explicá ${id}.`, guia: 'g', criterios: ['a', 'b'] })
const consignas = [consigna('c1'), consigna('c2'), consigna('c3')]
const AHORA = Date.UTC(2026, 11, 20, 15, 0, 0)
const largo = 'x'.repeat(MINIMO_RESPUESTA)

const armar = (extra: Partial<Parameters<typeof armarBorradorDelTP>[0]> = {}) =>
  armarBorradorDelTP({ programId: 12, temas: ['Fracciones'], consignas, firma: 'f1', emitidoEn: AHORA, textos: {}, ...extra }, { ahora: new Date(AHORA) })

function almacenDeMentira(inicial: Record<string, string> = {}) {
  const datos = new Map(Object.entries(inicial))
  return {
    datos,
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  }
}

describe('CM1 · borrador del trabajo práctico', () => {
  it('la clave es distinta para dos personas en la misma materia y para dos materias de la misma persona', () => {
    expect(claveDelTP('ana', 12)).not.toBe(claveDelTP('beto', 12))
    expect(claveDelTP('ana', 12)).not.toBe(claveDelTP('ana', 13))
    expect(claveDelTP('ana', 12)).toBe(claveDelTP('ana', 12))
  })

  it('vale con 6 días 23 h 59 min desde que se armó y no con 7 días (CQ3)', () => {
    const casi = armar({ emitidoEn: AHORA - VIGENCIA_DE_LA_FIRMA_MS + 60_000 })
    const justo = armar({ emitidoEn: AHORA - VIGENCIA_DE_LA_FIRMA_MS })
    expect(borradorDelTPVigente(casi, AHORA)).toBe(true)
    expect(borradorDelTPVigente(justo, AHORA)).toBe(false)
  })

  it('ida y vuelta: lo guardado se lee igual', () => {
    const b = armar({ textos: { c1: largo }, tipoDeTrabajo: 'caso' })
    expect(leerBorradorDelTP(JSON.stringify(b), 12)).toEqual(b)
  })

  it('descarta consignas mal formadas, sin firma, de otra materia o ilegibles', () => {
    const ok = armar()
    const crudo = (cambio: object) => JSON.stringify({ ...ok, ...cambio })
    expect(leerBorradorDelTP(crudo({}), 12)).not.toBeNull()
    expect(leerBorradorDelTP(crudo({}), 13)).toBeNull()
    expect(leerBorradorDelTP(crudo({ firma: '' }), 12)).toBeNull()
    expect(leerBorradorDelTP(crudo({ firma: undefined }), 12)).toBeNull()
    expect(leerBorradorDelTP(crudo({ consignas: [] }), 12)).toBeNull()
    expect(leerBorradorDelTP(crudo({ consignas: [{ id: 'c1' }] }), 12)).toBeNull()
    expect(leerBorradorDelTP(crudo({ consignas: [{ ...consigna('c1'), criterios: [1] }] }), 12)).toBeNull()
    expect(leerBorradorDelTP(crudo({ consignas: [consigna('c1'), consigna('c1')] }), 12)).toBeNull()
    expect(leerBorradorDelTP(crudo({ textos: { c1: 5 } }), 12)).toBeNull()
    expect(leerBorradorDelTP(crudo({ emitidoEn: 'ayer' }), 12)).toBeNull()
    expect(leerBorradorDelTP('{no es json', 12)).toBeNull()
    expect(leerBorradorDelTP('null', 12)).toBeNull()
    expect(leerBorradorDelTP(null, 12)).toBeNull()
  })

  it('ignora lo escrito de una consigna que no existe y cae al tipo de siempre si el guardado no es conocido', () => {
    const leido = leerBorradorDelTP(JSON.stringify({ ...armar(), tipoDeTrabajo: 'raro', textos: { c1: largo, zzz: 'otra' } }), 12)
    expect(leido?.textos).toEqual({ c1: largo })
    expect(leido?.tipoDeTrabajo).toBe('variado')
  })

  it('el resumen cuenta como respondida la consigna que llega a MINIMO_RESPUESTA', () => {
    const b = armar({ textos: { c1: largo, c2: 'x'.repeat(MINIMO_RESPUESTA - 1), c3: `  ${largo}  ` } })
    expect(resumenDelTP(b)).toEqual({ conRespuesta: 2, total: 3 })
    expect(resumenDelTP(armar())).toEqual({ conRespuesta: 0, total: 3 })
  })

  it('guardar, cargar y descartar con un almacén', () => {
    const a = almacenDeMentira()
    const b = armar({ textos: { c1: largo } })
    expect(guardarBorradorDelTP(a, 'ana', b)).toBe(true)
    expect(cargarBorradorDelTP(a, 'ana', 12, AHORA)).toEqual(b)
    expect(cargarBorradorDelTP(a, 'beto', 12, AHORA)).toBeNull()
    expect(cargarBorradorDelTP(a, 'ana', 13, AHORA)).toBeNull()
    descartarBorradorDelTP(a, 'ana', 12)
    expect(cargarBorradorDelTP(a, 'ana', 12, AHORA)).toBeNull()
    expect(a.datos.size).toBe(0)
  })

  it('un borrador vencido o mal formado se borra al cargarlo', () => {
    const a = almacenDeMentira()
    guardarBorradorDelTP(a, 'ana', armar({ emitidoEn: AHORA - VIGENCIA_DE_LA_FIRMA_MS }))
    expect(cargarBorradorDelTP(a, 'ana', 12, AHORA)).toBeNull()
    expect(a.datos.size).toBe(0)
    a.setItem(claveDelTP('ana', 12), '{roto')
    expect(cargarBorradorDelTP(a, 'ana', 12, AHORA)).toBeNull()
    expect(a.datos.size).toBe(0)
  })

  it('un localStorage bloqueado o lleno no rompe nada', () => {
    const roto = {
      getItem: () => {
        throw new Error('bloqueado')
      },
      setItem: () => {
        throw new Error('lleno')
      },
      removeItem: () => {
        throw new Error('bloqueado')
      },
    }
    expect(guardarBorradorDelTP(roto, 'ana', armar())).toBe(false)
    expect(cargarBorradorDelTP(roto, 'ana', 12, AHORA)).toBeNull()
    expect(() => descartarBorradorDelTP(roto, 'ana', 12)).not.toThrow()
    expect(guardarBorradorDelTP(null, 'ana', armar())).toBe(false)
    expect(cargarBorradorDelTP(null, 'ana', 12, AHORA)).toBeNull()
    expect(() => descartarBorradorDelTP(null, 'ana', 12)).not.toThrow()
  })
})
