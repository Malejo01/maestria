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
  salioDelTP,
  marcarSalidaDelTP,
  limpiarSalidaDelTP,
  fechaHastaLaQueSeGuardaElTP,
  estadoDelBorradorDelTP,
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

describe('CQ7a · salida con «Volver a la materia», fecha de vencimiento y aviso de vencido', () => {
  it('la marca de salida es por persona y materia, y se consume una vez', () => {
    const s = almacenDeMentira()
    expect(salioDelTP(s, 'u1', 12)).toBe(false)
    marcarSalidaDelTP(s, 'u1', 12)
    expect(salioDelTP(s, 'u1', 12)).toBe(true)
    expect(salioDelTP(s, 'u1', 13)).toBe(false)
    expect(salioDelTP(s, 'u2', 12)).toBe(false)
    limpiarSalidaDelTP(s, 'u1', 12)
    expect(salioDelTP(s, 'u1', 12)).toBe(false)
  })

  it('una marca de más de 30 s quedó colgada: se ignora y se limpia; con 29 s todavía vale', () => {
    const s = almacenDeMentira()
    marcarSalidaDelTP(s, 'u1', 12, AHORA)
    expect(salioDelTP(s, 'u1', 12, AHORA + 29_000)).toBe(true)
    expect(salioDelTP(s, 'u1', 12, AHORA + 31_000)).toBe(false)
    expect(s.datos.size).toBe(0)
  })

  it('un almacén nulo o que tira no rompe nada', () => {
    expect(() => marcarSalidaDelTP(null, 'u1', 12)).not.toThrow()
    expect(salioDelTP(null, 'u1', 12)).toBe(false)
    const roto = { getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') }, removeItem: () => { throw new Error('x') } }
    expect(() => marcarSalidaDelTP(roto, 'u1', 12)).not.toThrow()
    expect(salioDelTP(roto, 'u1', 12)).toBe(false)
    expect(() => limpiarSalidaDelTP(roto, 'u1', 12)).not.toThrow()
  })

  it('la fecha hasta la que se guarda es emitido + 7 días, en es-AR con día y mes', () => {
    const emitido = Date.UTC(2026, 11, 20, 15, 0, 0)
    expect(fechaHastaLaQueSeGuardaElTP(emitido)).toBe('27 de diciembre')
  })

  it('el estado distingue sin borrador, vigente y vencido, y no borra nada', () => {
    const s = almacenDeMentira()
    expect(estadoDelBorradorDelTP(s, 'u1', 12, AHORA)).toEqual({ borrador: null, vencido: false })
    guardarBorradorDelTP(s, 'u1', armar({ emitidoEn: AHORA - 1000 }))
    const vigenteE = estadoDelBorradorDelTP(s, 'u1', 12, AHORA)
    expect(vigenteE.vencido).toBe(false)
    expect(vigenteE.borrador?.firma).toBe('f1')
    guardarBorradorDelTP(s, 'u1', armar({ emitidoEn: AHORA - VIGENCIA_DE_LA_FIRMA_MS - 1000 }))
    expect(estadoDelBorradorDelTP(s, 'u1', 12, AHORA)).toEqual({ borrador: null, vencido: true })
    expect(s.datos.has(claveDelTP('u1', 12))).toBe(true)
  })

  it('un emitidoEn adelantado respecto del reloj local (más de 5 min) se trata como vigente, no como vencido', () => {
    const s = almacenDeMentira()
    guardarBorradorDelTP(s, 'u1', armar({ emitidoEn: AHORA + 10 * 60_000 }))
    const e = estadoDelBorradorDelTP(s, 'u1', 12, AHORA)
    expect(e.vencido).toBe(false)
    expect(e.borrador?.firma).toBe('f1')
  })

  it('un borrador mal formado no es «vencido»', () => {
    const s = almacenDeMentira({ [claveDelTP('u1', 12)]: '{no es json' })
    expect(estadoDelBorradorDelTP(s, 'u1', 12, AHORA)).toEqual({ borrador: null, vencido: false })
  })
})
