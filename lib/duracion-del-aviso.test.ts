/** LS405 · Un aviso de error no se va antes de poder leerlo: ~1 s cada 15 caracteres, con un mínimo y un tope. */
import { describe, expect, it } from 'vitest'
import { DURACION_MAXIMA_MS, DURACION_MINIMA_ERROR_MS, duracionDelAviso } from './duracion-del-aviso'

describe('duracionDelAviso', () => {
  it('los avisos que no son de error siguen con el tiempo por defecto de Radix (undefined)', () => {
    expect(duracionDelAviso({ variant: 'default', title: 'Listo', description: 'x'.repeat(500) })).toBeUndefined()
    expect(duracionDelAviso({ title: 'Listo' })).toBeUndefined()
  })

  it('un error corto dura el mínimo', () => {
    expect(duracionDelAviso({ variant: 'destructive', title: 'No se pudo', description: 'Probá de nuevo.' })).toBe(DURACION_MINIMA_ERROR_MS)
  })

  it('un error largo dura 1 s por cada 15 caracteres', () => {
    const d = duracionDelAviso({ variant: 'destructive', title: 'a'.repeat(30), description: 'b'.repeat(150) })
    expect(d).toBe(12_000) // 180 caracteres / 15
  })

  it('redondea hacia arriba y respeta el tope', () => {
    expect(duracionDelAviso({ variant: 'destructive', description: 'x'.repeat(151) })).toBe(11_000)
    expect(duracionDelAviso({ variant: 'destructive', description: 'x'.repeat(5000) })).toBe(DURACION_MAXIMA_MS)
  })

  it('un contenido que no es texto (elementos) cuenta como el mínimo', () => {
    expect(duracionDelAviso({ variant: 'destructive', title: { type: 'span' } as never, description: 12 as never })).toBe(DURACION_MINIMA_ERROR_MS)
  })

  it('una duración puesta a mano no se pisa', () => {
    expect(duracionDelAviso({ variant: 'destructive', title: 'x'.repeat(900), duration: 3000 })).toBe(3000)
  })
})
