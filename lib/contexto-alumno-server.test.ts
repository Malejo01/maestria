import { beforeEach, describe, expect, it, vi } from 'vitest'

/** BJ3 · El contexto del alumno en el servidor. Datos ficticios. */
const m = vi.hoisted(() => ({ grupos: false, materias: false, set: vi.fn(), falla: false }))
vi.mock('@/lib/db', () => ({
  sql: async () => {
    if (m.falla) throw new Error('boom')
    return [{ tiene: m.grupos }]
  },
}))
vi.mock('@/lib/autodidacta-server', () => ({ tieneMateriasPersonales: async () => m.materias }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('next/headers', () => ({ cookies: async () => ({ set: m.set }) }))

import { calcularContextoAlumno, escribirContextoDelAlumno } from './contexto-alumno-server'
import { COOKIE_CONTEXTO_ALUMNO } from './contexto-alumno'

beforeEach(() => {
  m.grupos = false
  m.materias = false
  m.falla = false
  m.set.mockClear()
})

describe('calcularContextoAlumno', () => {
  it('los tres casos', async () => {
    m.materias = true
    expect(await calcularContextoAlumno('u1')).toBe('materias')
    m.grupos = true
    expect(await calcularContextoAlumno('u1')).toBe('grupos-materias')
    m.materias = false
    expect(await calcularContextoAlumno('u1')).toBe('grupos')
    m.grupos = false
    expect(await calcularContextoAlumno('u1')).toBe('nada')
  })
})

describe('escribirContextoDelAlumno', () => {
  it('guarda la cookie con el id de la cuenta', async () => {
    m.materias = true
    expect(await escribirContextoDelAlumno('u1')).toBe('materias')
    expect(m.set).toHaveBeenCalledWith(COOKIE_CONTEXTO_ALUMNO, 'materias.u1', expect.objectContaining({ httpOnly: true, path: '/' }))
  })

  it('si la base falla no rompe ni guarda nada', async () => {
    m.falla = true
    expect(await escribirContextoDelAlumno('u1')).toBeNull()
    expect(m.set).not.toHaveBeenCalled()
  })
})
