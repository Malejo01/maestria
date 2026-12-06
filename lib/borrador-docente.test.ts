import { describe, expect, it } from 'vitest'
import { esBorrador, faltantes, puedeCompletar, sePuedeAsignar } from './borrador-docente'
import { tareaDesdeFila } from './tarea-docente'

describe('esBorrador / sePuedeAsignar', () => {
  it('lee la marca como viene de to_jsonb (texto) o como booleano', () => {
    expect(esBorrador('true')).toBe(true)
    expect(esBorrador(true)).toBe(true)
    expect(esBorrador('false')).toBe(false)
    expect(esBorrador(null)).toBe(false)
    expect(esBorrador(undefined)).toBe(false)
  })

  it('un borrador no se asigna; sin la 058 (sin marca) todo se asigna como antes', () => {
    expect(sePuedeAsignar({ borrador: 'true' })).toBe(false)
    expect(sePuedeAsignar({ borrador: 'false' })).toBe(true)
    expect(sePuedeAsignar({})).toBe(true)
    expect(sePuedeAsignar(null)).toBe(true)
  })
})

describe('faltantes / puedeCompletar', () => {
  it('cuenta las que faltan, sin negativos', () => {
    expect(faltantes(10, 3)).toBe(7)
    expect(faltantes(10, 12)).toBe(0)
  })

  it('«Completar las que faltan» sólo con cortado y alguna faltante', () => {
    expect(puedeCompletar('cortado', 10, 6)).toBe(true)
    expect(puedeCompletar('cortado', 10, 10)).toBe(false)
    expect(puedeCompletar('generando', 10, 6)).toBe(false)
    expect(puedeCompletar('listo', 10, 6)).toBe(false)
    expect(puedeCompletar('error', 10, 6)).toBe(false)
  })
})

describe('tareaDesdeFila y el borrador', () => {
  const fila = { id: 1, user_id: 'u', teacher_program_id: 2, title: 'T', subject_name: 'M', mode: 'teorico', status: 'saved' }

  it('marca el borrador cuando la fila lo dice', () => {
    expect(tareaDesdeFila({ ...fila, borrador: 'true' }).borrador).toBe(true)
  })

  it('sin la 058 la columna no viene y no es borrador', () => {
    expect(tareaDesdeFila(fila).borrador).toBeUndefined()
    expect(tareaDesdeFila({ ...fila, borrador: null }).borrador).toBeUndefined()
  })
})
