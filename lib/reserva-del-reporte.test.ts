import { describe, expect, it } from 'vitest'
import { POSICION_DEL_REPORTE, RESERVA_DEL_REPORTE } from './reserva-del-reporte'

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
