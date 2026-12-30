import { beforeEach, describe, expect, it } from 'vitest'
import { borrarArmados, guardarArmado, hayArmado, leerArmado } from './armado-recordado'

/** L63 · Lo elegido al armar una tarea, guardado en la pestaña por si se recarga antes de la primera pregunta. */
function almacenDeMentira() {
  const datos = new Map<string, string>()
  return {
    datos,
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
    key: (i: number) => [...datos.keys()][i] ?? null,
    get length() {
      return datos.size
    },
  }
}
const ARMADO = { temas: ['t1', 't2'], modo: 'mixto' as const, cantidad: 8, tipos: ['multiple_choice' as const, 'numeric' as const] }
const AHORA = 1_000_000_000_000
let almacen: ReturnType<typeof almacenDeMentira>
beforeEach(() => {
  almacen = almacenDeMentira()
})

describe('armado recordado', () => {
  it('vuelve como se guardó, solo para esa docente y esa materia', () => {
    guardarArmado(almacen, 'ana', '5', ARMADO, AHORA)
    expect(leerArmado(almacen, 'ana', '5', AHORA)).toEqual(ARMADO)
    expect(leerArmado(almacen, 'beto', '5', AHORA)).toBeNull()
    expect(leerArmado(almacen, 'ana', '15', AHORA)).toBeNull()
    expect(hayArmado(almacen, '5')).toBe(true)
    expect(hayArmado(almacen, '15')).toBe(false)
  })

  it('no guarda texto libre: lo que sobre del pedido no entra', () => {
    guardarArmado(almacen, 'ana', '5', { ...ARMADO, consigna: 'texto' } as never, AHORA)
    expect([...almacen.datos.values()][0]).not.toContain('texto')
  })

  it.each([
    ['no es json', '{'],
    ['otra forma', '[1]'],
    ['nulo', 'null'],
    ['otra versión', JSON.stringify({ ...ARMADO, v: 9, en: AHORA })],
    ['de hace más de un día', JSON.stringify({ ...ARMADO, v: 1, en: AHORA - 25 * 3_600_000 })],
    ['temas que no son textos', JSON.stringify({ ...ARMADO, temas: [1], v: 1, en: AHORA })],
    ['modo desconocido', JSON.stringify({ ...ARMADO, modo: 'x', v: 1, en: AHORA })],
    ['cantidad imposible', JSON.stringify({ ...ARMADO, cantidad: 9999, v: 1, en: AHORA })],
    ['tipo desconocido', JSON.stringify({ ...ARMADO, tipos: ['x'], v: 1, en: AHORA })],
    ['sin tipos', JSON.stringify({ ...ARMADO, tipos: [], v: 1, en: AHORA })],
  ])('%s: se ignora sin romper', (_n, crudo) => {
    almacen.setItem('maestria:armar:ana:5', crudo)
    expect(leerArmado(almacen, 'ana', '5', AHORA)).toBeNull()
  })

  it('borrar por materia no toca las otras; sin materia, todas; y deja lo ajeno', () => {
    guardarArmado(almacen, 'ana', '5', ARMADO, AHORA)
    guardarArmado(almacen, 'ana', '7', ARMADO, AHORA)
    almacen.setItem('otra', '1')
    borrarArmados(almacen, '5')
    expect([...almacen.datos.keys()]).toEqual(['maestria:armar:ana:7', 'otra'])
    borrarArmados(almacen)
    expect([...almacen.datos.keys()]).toEqual(['otra'])
  })

  it('un almacén roto o ausente no rompe', () => {
    const roto = { getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') }, removeItem: () => {}, key: () => { throw new Error('x') }, length: 1 }
    expect(() => guardarArmado(roto, 'ana', '5', ARMADO, AHORA)).not.toThrow()
    expect(leerArmado(roto, 'ana', '5', AHORA)).toBeNull()
    expect(hayArmado(roto, '5')).toBe(false)
    expect(() => borrarArmados(roto)).not.toThrow()
    expect(leerArmado(null, 'ana', '5')).toBeNull()
  })
})
