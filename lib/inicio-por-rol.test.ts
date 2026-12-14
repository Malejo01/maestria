import { describe, expect, it } from 'vitest'
import { inicioPorRol } from './inicio-por-rol'

describe('BD10 · inicioPorRol', () => {
  it('docente: su inicio', () => expect(inicioPorRol({ role: 'DOCENTE', isGuest: false })).toBe('/teacher'))
  it('alumno con cuenta: /aulas', () => expect(inicioPorRol({ role: 'ALUMNO', isGuest: false })).toBe('/aulas'))
  it('invitado: su aula', () => expect(inicioPorRol({ role: 'ALUMNO', isGuest: true })).toBe('/aulas'))
  it('sin sesión: la entrada', () => expect(inicioPorRol(null)).toBe('/'))
  it('cuenta sin rol elegido: /aulas', () => expect(inicioPorRol({ role: null, isGuest: false })).toBe('/aulas'))
})
