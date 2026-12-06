// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import {
  CLAVE_DE_PERFIL,
  cookieDePerfil,
  guardarPerfil,
  leerPerfilGuardado,
  normalizarPerfil,
  perfilDeLaCookie,
  perfilEfectivo,
  perfilPorDefecto,
  vistaPorDefecto,
} from './perfil-de-inicio'

const almacen = () => {
  const datos = new Map<string, string>()
  return { getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => void datos.set(k, v) }
}
const roto = {
  getItem: () => {
    throw new Error('bloqueado')
  },
  setItem: () => {
    throw new Error('bloqueado')
  },
}

describe('perfil de inicio (AN1)', () => {
  it('arranca según la modalidad: particular → alumnos; curso o sin dato → cursos', () => {
    expect(perfilPorDefecto('particular')).toBe('alumnos')
    expect(perfilPorDefecto('curso')).toBe('cursos')
    expect(perfilPorDefecto(null)).toBe('cursos')
    expect(perfilPorDefecto(undefined)).toBe('cursos')
  })

  it('lo guardado manda sobre la modalidad; lo raro se ignora', () => {
    expect(perfilEfectivo('particular', 'ambos')).toBe('ambos')
    expect(perfilEfectivo('curso', 'alumnos')).toBe('alumnos')
    expect(perfilEfectivo('curso', null)).toBe('cursos')
    expect(normalizarPerfil('basura')).toBeNull()
    expect(normalizarPerfil(' Ambos ')).toBe('ambos')
    expect(normalizarPerfil(3)).toBeNull()
  })

  it('con «los dos», la vista de arranque sigue a la modalidad', () => {
    expect(vistaPorDefecto('alumnos', 'curso')).toBe('alumnos')
    expect(vistaPorDefecto('cursos', 'particular')).toBe('grupos')
    expect(vistaPorDefecto('ambos', 'particular')).toBe('alumnos')
    expect(vistaPorDefecto('ambos', 'curso')).toBe('grupos')
  })

  it('guarda y lee del storage; sin storage no se rompe', () => {
    const a = almacen()
    expect(leerPerfilGuardado(a)).toBeNull()
    guardarPerfil('ambos', a)
    expect(a.getItem(CLAVE_DE_PERFIL)).toBe('ambos')
    expect(leerPerfilGuardado(a)).toBe('ambos')
    expect(leerPerfilGuardado(roto, null)).toBeNull()
    expect(() => guardarPerfil('alumnos', roto)).not.toThrow()
    expect(leerPerfilGuardado(null, null)).toBeNull()
    // La cookie manda sobre el storage.
    expect(leerPerfilGuardado(roto, 'a=1; maestria_inicio=cursos')).toBe('cursos')
    const b = almacen()
    b.setItem(CLAVE_DE_PERFIL, 'alumnos')
    expect(leerPerfilGuardado(b, 'maestria_inicio=ambos')).toBe('ambos')
    expect(perfilDeLaCookie('maestria_inicio=basura')).toBeNull()
  })

  it('sin cookie pero con storage, usa el storage y reescribe la cookie', () => {
    document.cookie = 'maestria_inicio=; path=/; max-age=0'
    const a = almacen()
    a.setItem(CLAVE_DE_PERFIL, 'cursos')
    expect(leerPerfilGuardado(a, '')).toBe('cursos')
    expect(document.cookie).toContain('maestria_inicio=cursos')
  })

  it('la cookie lleva Secure sólo si se pide (https)', () => {
    expect(cookieDePerfil('ambos')).not.toMatch(/secure/)
    expect(cookieDePerfil('ambos', true)).toMatch(/; secure$/)
  })

  it('la cookie es sólo el nombre del perfil, sin datos de la persona', () => {
    expect(cookieDePerfil('cursos')).toMatch(/^maestria_inicio=cursos; path=\/; max-age=\d+; samesite=lax$/)
  })
})
