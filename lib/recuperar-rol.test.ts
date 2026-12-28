// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { destinoAlRecuperar, recuperarRol } from './recuperar-rol'
import { rolQueFaltaEnLaSesion } from './session-profile-sync'

const DOCENTE = { role: 'DOCENTE', isOnboarded: true }
const ALUMNO = { role: 'ALUMNO', isOnboarded: true }

describe('EQE1.1 · rolQueFaltaEnLaSesion', () => {
  it('distinto rol, o sin la bienvenida en la sesión: el de la base', () => {
    expect(rolQueFaltaEnLaSesion(DOCENTE, ALUMNO)).toBe('DOCENTE')
    expect(rolQueFaltaEnLaSesion(ALUMNO, DOCENTE)).toBe('ALUMNO')
    expect(rolQueFaltaEnLaSesion(ALUMNO, { role: null, isOnboarded: false })).toBe('ALUMNO')
  })
  it('iguales, cuenta nueva o sin datos: nada', () => {
    expect(rolQueFaltaEnLaSesion(DOCENTE, DOCENTE)).toBeNull()
    expect(rolQueFaltaEnLaSesion({ role: null, isOnboarded: false }, { role: null, isOnboarded: false })).toBeNull()
    expect(rolQueFaltaEnLaSesion({ role: 'DOCENTE', isOnboarded: false }, { role: null, isOnboarded: false })).toBeNull()
    expect(rolQueFaltaEnLaSesion(null, ALUMNO)).toBeNull()
  })
})

describe('EQE1.1 · recuperarRol', () => {
  const refrescar = vi.fn(async () => {})
  const ir = vi.fn()
  beforeEach(() => {
    refrescar.mockReset()
    refrescar.mockResolvedValue(undefined)
    ir.mockReset()
    sessionStorage.clear()
  })
  afterEach(() => vi.restoreAllMocks())

  it('refresca la sesión y recién después lleva al inicio del rol guardado', async () => {
    ir.mockImplementation(() => expect(refrescar).toHaveBeenCalledOnce())
    expect(await recuperarRol(DOCENTE, ALUMNO, refrescar, ir)).toBe(true)
    expect(ir).toHaveBeenCalledExactlyOnceWith('/teacher')
  })
  it('con la sesión al día no hace nada', async () => {
    expect(await recuperarRol(ALUMNO, ALUMNO, refrescar, ir)).toBe(false)
    expect(refrescar).not.toHaveBeenCalled()
  })
  it('si la sesión sigue vieja al recargar, no entra en un bucle', async () => {
    await recuperarRol(DOCENTE, ALUMNO, refrescar, ir)
    expect(await recuperarRol(DOCENTE, ALUMNO, refrescar, ir)).toBe(false)
    expect(ir).toHaveBeenCalledOnce()
  })
  it('un cambio enseguida al otro rol sí se atiende', async () => {
    await recuperarRol(DOCENTE, ALUMNO, refrescar, ir)
    expect(await recuperarRol(ALUMNO, DOCENTE, refrescar, ir)).toBe(true)
    expect(ir).toHaveBeenLastCalledWith('/aulas')
  })
  it('desde un link se recarga esa pantalla, no se pierde', () => {
    expect(destinoAlRecuperar('DOCENTE', '/teacher/institucion/unirse/abc')).toBeNull()
    expect(destinoAlRecuperar('ALUMNO', '/aula/ABC123')).toBeNull()
    expect(destinoAlRecuperar('DOCENTE', '/aulas')).toBe('/teacher')
    expect(destinoAlRecuperar('ALUMNO', '/teacher')).toBe('/aulas')
  })
  it('si el refresco falla, no navega y quien llama sigue', async () => {
    refrescar.mockRejectedValueOnce(new Error('sin red'))
    expect(await recuperarRol(DOCENTE, ALUMNO, refrescar, ir)).toBe(false)
    expect(ir).not.toHaveBeenCalled()
  })
})
