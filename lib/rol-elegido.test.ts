import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aUserRole, esRolElegido, guardarRolElegido, leerRolElegido, olvidarRolElegido } from './rol-elegido'

/** LS334 · El rol que se eligió en la entrada sobrevive a la ida y vuelta a Google (localStorage); sin almacenamiento, no rompe. */
function almacenamiento() {
  const datos = new Map<string, string>()
  return {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  }
}

beforeEach(() => vi.stubGlobal('localStorage', almacenamiento()))
afterEach(() => vi.unstubAllGlobals())

describe('rol elegido', () => {
  it('esRolElegido solo acepta «docente» y «alumno» (un valor manipulado no sirve)', () => {
    expect(esRolElegido('docente')).toBe(true)
    expect(esRolElegido('alumno')).toBe(true)
    for (const x of ['DOCENTE', 'admin', '', null, undefined, 1]) expect(esRolElegido(x), String(x)).toBe(false)
  })
  it('aUserRole: docente -> DOCENTE, alumno -> ALUMNO', () => {
    expect(aUserRole('docente')).toBe('DOCENTE')
    expect(aUserRole('alumno')).toBe('ALUMNO')
  })
  it('guarda, lee y olvida', () => {
    expect(leerRolElegido()).toBeNull()
    guardarRolElegido('docente')
    expect(leerRolElegido()).toBe('docente')
    olvidarRolElegido()
    expect(leerRolElegido()).toBeNull()
  })
  it('un valor inválido guardado a mano se lee como null (no se deja pasar un rol inventado)', () => {
    localStorage.setItem('maestria-rol-elegido', 'ADMIN')
    expect(leerRolElegido()).toBeNull()
  })
  it('sin almacenamiento (modo privado, bloqueado) nada lanza', () => {
    const roto = { getItem: () => { throw new Error('bloqueado') }, setItem: () => { throw new Error('bloqueado') }, removeItem: () => { throw new Error('bloqueado') } }
    vi.stubGlobal('localStorage', roto)
    expect(() => guardarRolElegido('alumno')).not.toThrow()
    expect(leerRolElegido()).toBeNull()
    expect(() => olvidarRolElegido()).not.toThrow()
  })
})
