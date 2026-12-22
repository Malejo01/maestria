import { describe, expect, it } from 'vitest'
import { TOPE_DE_BYTES, borrar, claveLocal, guardar, leer, type Almacen } from './borrador-local'

function almacen(): Almacen & { datos: Map<string, string> } {
  const datos = new Map<string, string>()
  return { datos, getItem: (k) => datos.get(k) ?? null, setItem: (k, v) => void datos.set(k, v), removeItem: (k) => void datos.delete(k) }
}
const roto: Almacen = {
  getItem: () => { throw new Error('bloqueado') },
  setItem: () => { throw new Error('cuota') },
  removeItem: () => { throw new Error('bloqueado') },
}
const hoy = new Date('2026-12-22T12:00:00Z')

describe('borrador local (EQB7.5)', () => {
  it('guarda y recupera lo escrito', () => {
    const a = almacen()
    expect(guardar(a, 'u1', 'materia-nueva', { nombre: 'Física' }, hoy)).toBe(true)
    expect(leer(a, 'u1', 'materia-nueva', hoy)).toEqual({ valor: { nombre: 'Física' }, guardadoEl: hoy.toISOString() })
  })
  it('borrar lo descarta', () => {
    const a = almacen()
    guardar(a, 'u1', 'k', 1, hoy)
    borrar(a, 'u1', 'k')
    expect(leer(a, 'u1', 'k', hoy)).toBeNull()
  })
  it('vence a los 7 días', () => {
    const a = almacen()
    guardar(a, 'u1', 'k', 1, hoy)
    expect(leer(a, 'u1', 'k', new Date('2026-12-29T11:00:00Z'))?.valor).toBe(1)
    expect(leer(a, 'u1', 'k', new Date('2026-12-29T13:00:00Z'))).toBeNull()
    expect(a.datos.size).toBe(0)
  })
  it('otra cuenta no lo ve', () => {
    const a = almacen()
    guardar(a, 'ana', 'k', 'secreto', hoy)
    expect(leer(a, 'bruno', 'k', hoy)).toBeNull()
    // Aunque alguien copie el valor a la clave de Bruno, el dueño guardado no coincide.
    a.datos.set(claveLocal('bruno', 'k'), a.datos.get(claveLocal('ana', 'k'))!)
    expect(leer(a, 'bruno', 'k', hoy)).toBeNull()
    expect(leer(a, 'ana', 'k', hoy)?.valor).toBe('secreto')
  })
  it('descarta otra versión del esquema o basura', () => {
    const a = almacen()
    a.datos.set(claveLocal('u1', 'k'), JSON.stringify({ version: 99, duenio: 'u1', guardadoEl: hoy.toISOString(), valor: 1 }))
    expect(leer(a, 'u1', 'k', hoy)).toBeNull()
    a.datos.set(claveLocal('u1', 'k'), 'no es json')
    expect(leer(a, 'u1', 'k', hoy)).toBeNull()
  })
  it('no guarda sin dueño ni sobre el tope', () => {
    const a = almacen()
    expect(guardar(a, '', 'k', 1, hoy)).toBe(false)
    expect(guardar(a, 'u1', 'k', 'x'.repeat(TOPE_DE_BYTES), hoy)).toBe(false)
    expect(a.datos.size).toBe(0)
  })
  it('con el almacenamiento roto o ausente no rompe', () => {
    expect(guardar(roto, 'u1', 'k', 1, hoy)).toBe(false)
    expect(leer(roto, 'u1', 'k', hoy)).toBeNull()
    expect(() => borrar(roto, 'u1', 'k')).not.toThrow()
    expect(guardar(null, 'u1', 'k', 1, hoy)).toBe(false)
    expect(leer(null, 'u1', 'k', hoy)).toBeNull()
  })
})
