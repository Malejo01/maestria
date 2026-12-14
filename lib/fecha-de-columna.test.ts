import { describe, expect, it } from 'vitest'
import { fechaDeColumna } from './fecha-de-columna'

/**
 * LS361 · Una columna DATE no tiene hora ni zona. El driver la entrega como texto («2026-12-12») o como Date:
 * medianoche UTC, o medianoche de la zona del proceso (lo que arma `pg-types`). En las dos el resultado tiene
 * que ser el mismo día, con el servidor en UTC (Vercel) o en la zona de quien desarrolla en Argentina (UTC-3).
 * Se corre con TZ=UTC y con TZ=America/Argentina/Buenos_Aires (ver la guardia al final).
 */
describe('fechaDeColumna', () => {
  it('un texto AAAA-MM-DD queda igual', () => {
    expect(fechaDeColumna('2026-12-12')).toBe('2026-12-12')
  })

  it('un texto con hora se queda con el día que trae, sin pasar por la zona', () => {
    expect(fechaDeColumna('2026-12-12T00:00:00.000Z')).toBe('2026-12-12')
  })

  it('un Date de medianoche UTC da ese día', () => {
    expect(fechaDeColumna(new Date('2026-12-12T00:00:00.000Z'))).toBe('2026-12-12')
  })

  it('un Date de medianoche de la zona del proceso (lo que arma el driver) da ese día', () => {
    expect(fechaDeColumna(new Date(2026, 11, 12))).toBe('2026-12-12')
    expect(fechaDeColumna(new Date(2026, 0, 1))).toBe('2026-01-01')
  })

  it('lo que no es una fecha da null', () => {
    expect(fechaDeColumna(null)).toBeNull()
    expect(fechaDeColumna(undefined)).toBeNull()
    expect(fechaDeColumna('')).toBeNull()
    expect(fechaDeColumna('mañana')).toBeNull()
    expect(fechaDeColumna(new Date('x'))).toBeNull()
    expect(fechaDeColumna(42)).toBeNull()
  })
})
