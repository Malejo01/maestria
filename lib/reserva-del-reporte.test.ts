import { describe, expect, it } from 'vitest'
import { MARGEN_LATERAL_DEL_REPORTE, MARGEN_LATERAL_EN_CELULAR, DERECHA_DEL_REPORTE, MARGEN_LATERAL_DEL_REPORTE_CELULAR, POSICION_DEL_REPORTE, RESERVA_DEL_REPORTE } from './reserva-del-reporte'

const rem = (clase: string, delante: RegExp) => Number(clase.match(delante)![1])
const BOTON = { celular: 2.75, escritorio: 3 }
const AIRE = 1

describe('BD9 · el botón de reportar y el espacio que reserva van juntos', () => {
  for (const tamano of ['celular', 'escritorio'] as const) {
    it(`${tamano}: la reserva es separación + botón + aire`, () => {
      const separacion = rem(POSICION_DEL_REPORTE[tamano], /calc\(([\d.]+)rem/)
      const reserva = rem(RESERVA_DEL_REPORTE[tamano], /calc\(([\d.]+)rem/)
      expect(reserva).toBeCloseTo(separacion + BOTON[tamano] + AIRE)
    })
    it(`${tamano}: los dos suman las mismas barras fijas`, () => {
      for (const v of ['--alto-barra-inferior', 'safe-area-inset-bottom', '--alto-barra-de-accion']) {
        expect(POSICION_DEL_REPORTE[tamano]).toContain(v)
        expect(RESERVA_DEL_REPORTE[tamano]).toContain(v)
      }
    })
  }
})

describe('LS170 · el margen lateral deja pasar el botón de reportar', () => {
  it('cubre separación + ancho del botón + aire, menos el margen que ya tiene el contenido', () => {
    const separacion = Number(POSICION_DEL_REPORTE.escritorio.match(/calc\(([\d.]+)rem/)![1]) // 1.5
    const margenDelContenido = 1.5 // sm:px-6
    const aire = 0.5
    const hace = Number(MARGEN_LATERAL_DEL_REPORTE.match(/pr-(\d+)/)![1]) / 4 // pr-14 → 3.5rem
    expect(hace).toBeGreaterThanOrEqual(separacion + BOTON.escritorio + aire - margenDelContenido)
  })
})

describe('COM9b · el texto no pasa por debajo del botón en un celular (390 px)', () => {
  it('el margen cubre el aire + el botón + su separación menos el margen del contenido (px-4), y solo en pantallas chicas', () => {
    const separacion = Number(POSICION_DEL_REPORTE.celular.match(/calc\(([\d.]+)rem/)![1]) // 0.5 de abajo; a la derecha es right-4
    expect(separacion).toBeGreaterThan(0)
    const derecha = 1 // right-4
    const margenDelContenido = 1 // px-4
    const aire = 0.5
    const total = Number(MARGEN_LATERAL_EN_CELULAR.match(/pr-\[([\d.]+)rem\]/)![1])
    expect(total).toBeGreaterThanOrEqual(derecha + BOTON.celular + aire - margenDelContenido)
    expect(MARGEN_LATERAL_EN_CELULAR).toContain('sm:pr-0')
  })
})

describe('EQB9.9 · el margen lateral en el celular deja pasar el botón', () => {
  it('cubre separación + ancho + aire, menos el px-4 del contenido', () => {
    const derecha = Number(DERECHA_DEL_REPORTE.celular.match(/right-(\d+)/)![1]) / 4 // right-4 → 1rem
    const hace = Number(MARGEN_LATERAL_DEL_REPORTE_CELULAR.match(/^pr-(\d+)/)![1]) / 4 // pr-11 → 2.75rem
    expect(hace).toBeGreaterThanOrEqual(derecha + BOTON.celular + 0.5 - 1)
    expect(MARGEN_LATERAL_DEL_REPORTE_CELULAR).toContain('sm:pr-0')
  })
})
