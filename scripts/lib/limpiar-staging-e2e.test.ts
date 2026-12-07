import { describe, expect, it } from 'vitest'
import {
  esAlumnoEjemploParaBorrar,
  esDocenteAa4ParaBorrar,
  esIdProtegido,
  esIntentoE2EParaBorrar,
  esMasViejoQue,
  esMateriaE2E,
  esMateriaE2EParaBorrar,
  exigirMarcadorStaging,
  exigirStaging,
  opcionesDe,
  pasosDeLimpieza,
} from './limpiar-staging-e2e'

const ahora = new Date('2026-12-07T12:00:00Z')
const hace = (h: number) => new Date(ahora.getTime() - h * 3_600_000)

describe('limpiar-staging-e2e · qué entra', () => {
  it('una materia «E2E · » con más de 24 h entra; con menos, no; sin el prefijo, no', () => {
    expect(esMateriaE2EParaBorrar({ nombre: 'E2E · Geografía 2026-12-05 10:00', creada: hace(48) }, ahora)).toBe(true)
    expect(esMateriaE2EParaBorrar({ nombre: 'E2E · Geografía 2026-12-07 11:00', creada: hace(1) }, ahora)).toBe(false)
    expect(esMateriaE2EParaBorrar({ nombre: 'E2E · Geografía', creada: hace(24) }, ahora)).toBe(false)
    expect(esMateriaE2EParaBorrar({ nombre: 'Geografía E2E · ', creada: hace(100) }, ahora)).toBe(false)
    expect(esMateriaE2EParaBorrar({ nombre: 'E2E Geografía', creada: hace(100) }, ahora)).toBe(false)
    expect(esMateriaE2EParaBorrar({ nombre: 'Lengua', creada: hace(1000) }, ahora)).toBe(false)
  })
  it('una fecha ausente o ilegible no es vieja', () => {
    expect(esMasViejoQue(null, ahora, 24)).toBe(false)
    expect(esMasViejoQue('basura', ahora, 24)).toBe(false)
    expect(esMateriaE2E('E2E · x')).toBe(true)
  })
  it('un intento entra sólo si su materia es «E2E · » y tiene más de 24 h', () => {
    expect(esIntentoE2EParaBorrar({ materia: 'E2E · Lengua 5/12', completado: hace(30) }, ahora)).toBe(true)
    expect(esIntentoE2EParaBorrar({ materia: 'E2E · Lengua 7/12', completado: hace(2) }, ahora)).toBe(false)
    expect(esIntentoE2EParaBorrar({ materia: 'Lengua', completado: hace(500) }, ahora)).toBe(false)
  })
  it('un docente aa4-docente-* con más de 1 h entra; uno recién creado, no', () => {
    expect(esDocenteAa4ParaBorrar({ id: 'aa4-docente-17', creado: hace(5) }, ahora)).toBe(true)
    expect(esDocenteAa4ParaBorrar({ id: 'aa4-docente-17', creado: hace(0.5) }, ahora)).toBe(false)
    expect(esDocenteAa4ParaBorrar({ id: 'docente-17', creado: hace(50) }, ahora)).toBe(false)
  })
  it('un alumno ejemplo_* entra sólo si además está marcado como ejemplo', () => {
    expect(esAlumnoEjemploParaBorrar({ id: 'ejemplo_ab12', ejemplo: true })).toBe(true)
    expect(esAlumnoEjemploParaBorrar({ id: 'ejemplo_ab12', ejemplo: false })).toBe(false)
    expect(esAlumnoEjemploParaBorrar({ id: 'ejemploxab12', ejemplo: true })).toBe(false)
    expect(esAlumnoEjemploParaBorrar({ id: 'otro', ejemplo: true })).toBe(false)
  })
})

describe('limpiar-staging-e2e · lo que jamás entra', () => {
  it('los usuarios del seed están protegidos, aunque algo los matchee', () => {
    for (const id of ['stg-user-0008', 'stg-demo-sofia', 'stg-demo-irina', 'stg-v1-docente']) expect(esIdProtegido(id), id).toBe(true)
    for (const id of ['aa4-docente-1', 'ejemplo_x', 'guest_1']) expect(esIdProtegido(id), id).toBe(false)
    expect(esDocenteAa4ParaBorrar({ id: 'stg-demo-aa4-docente-1', creado: hace(100) }, ahora)).toBe(false)
    expect(esAlumnoEjemploParaBorrar({ id: 'stg-demo-ejemplo_1', ejemplo: true })).toBe(false)
  })
})

describe('limpiar-staging-e2e · el SQL', () => {
  const pasos = pasosDeLimpieza()
  it('cinco pasos, los usuarios al final, y todos con WHERE', () => {
    expect(pasos.map((p) => p.clave)).toEqual(['intentos', 'errores_frecuentes', 'materias', 'docentes_aa4', 'alumnos_ejemplo'])
    for (const p of pasos) {
      expect(p.borrar).toMatch(/^DELETE FROM \w+ WHERE .+/)
      expect(p.contar).toMatch(/WHERE/)
    }
  })
  it('sólo se borra de cuatro tablas, nunca de las que no son de prueba', () => {
    const tablas = pasos.map((p) => p.borrar.match(/^DELETE FROM (\w+)/)![1])
    expect(tablas).toEqual(['quiz_attempts', 'student_misconceptions', 'teacher_programs', 'users', 'users'])
  })
  it('materias e intentos: sólo el prefijo «E2E · » y sólo con más de 24 h', () => {
    for (const clave of ['intentos', 'errores_frecuentes', 'materias'] as const) {
      const p = pasos.find((x) => x.clave === clave)!
      expect(p.parametros).toEqual(['E2E · %'])
      expect(p.borrar).toMatch(/LIKE \$1/)
      expect(p.borrar).toMatch(/make_interval\(hours => 24\)/)
    }
  })
  it('los pasos de usuarios excluyen a los protegidos en el SQL', () => {
    for (const clave of ['docentes_aa4', 'alumnos_ejemplo'] as const) {
      const p = pasos.find((x) => x.clave === clave)!
      expect(p.borrar).toMatch(/NOT \(id LIKE ANY\(\$2\)\)/)
      expect(p.parametros[1]).toEqual(['stg-user-%', 'stg-demo-%', 'stg-v%'])
    }
    expect(pasos.find((x) => x.clave === 'docentes_aa4')!.parametros[0]).toBe('aa4-docente-%')
    expect(pasos.find((x) => x.clave === 'alumnos_ejemplo')!.parametros[0]).toBe('ejemplo\\_%')
    expect(pasos.find((x) => x.clave === 'alumnos_ejemplo')!.borrar).toMatch(/ejemplo = TRUE/)
  })
  it('el conteo usa la misma condición que el borrado', () => {
    for (const p of pasos) expect(p.contar.split('WHERE')[1].trim()).toBe(p.borrar.split('WHERE')[1].trim())
  })
})

describe('limpiar-staging-e2e · las compuertas', () => {
  it('el defecto es el modo seco; --aplicar borra; --dry-run gana', () => {
    expect(opcionesDe(['--env=staging']).aplicar).toBe(false)
    expect(opcionesDe(['--env=staging', '--aplicar']).aplicar).toBe(true)
    expect(opcionesDe(['--env=staging', '--aplicar', '--dry-run']).aplicar).toBe(false)
  })
  it('se niega sin --env=staging, y con un marcador que no sea staging', () => {
    expect(() => exigirStaging(['--aplicar'])).toThrow(/--env=staging/)
    expect(() => exigirStaging(['--env=production'])).toThrow()
    expect(() => exigirStaging(['--env=staging'])).not.toThrow()
    expect(() => exigirMarcadorStaging('production')).toThrow(/no se limpia nada/)
    expect(() => exigirMarcadorStaging('development')).toThrow()
    expect(() => exigirMarcadorStaging('staging')).not.toThrow()
  })
})
