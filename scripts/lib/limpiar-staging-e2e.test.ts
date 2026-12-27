import { describe, expect, it, vi } from 'vitest'
import {
  esDocenteAa4ParaBorrar,
  esIdProtegido,
  HORAS_MINIMAS_DE_MATERIA,
  esIntentoE2EParaBorrar,
  esMasViejoQue,
  esMateriaE2E,
  esMateriaE2EParaBorrar,
  correrLimpieza,
  exigirMarcadorStaging,
  exigirStaging,
  opcionesDe,
  pasosDeLimpieza,
  SQL_E2E_EN_CURSO,
  SQL_GUARDIA_E2E_EN_CURSO,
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
  it('los alumnos ejemplo_* (la demo de un docente) no tienen paso: no se tocan', () => {
    expect(pasosDeLimpieza().some((p) => /ejemplo/.test(p.borrar) || /ejemplo/.test(p.clave))).toBe(false)
  })
})

describe('limpiar-staging-e2e · lo que jamás entra', () => {
  it('los usuarios del seed están protegidos, aunque algo los matchee', () => {
    for (const id of ['stg-user-0008', 'stg-demo-sofia', 'stg-demo-irina', 'stg-v1-docente']) expect(esIdProtegido(id), id).toBe(true)
    for (const id of ['aa4-docente-1', 'ejemplo_x', 'guest_1']) expect(esIdProtegido(id), id).toBe(false)
    expect(esDocenteAa4ParaBorrar({ id: 'stg-demo-aa4-docente-1', creado: hace(100) }, ahora)).toBe(false)
  })
})

describe('limpiar-staging-e2e · el SQL', () => {
  const pasos = pasosDeLimpieza()
  it('seis pasos (CS1 sumó las tareas «E2E · »), los usuarios al final, y todos con WHERE', () => {
    expect(pasos.map((p) => p.clave)).toEqual(['intentos', 'errores_frecuentes', 'tareas_e2e', 'materias', 'docentes_aa4', 'invitados_portal'])
    for (const p of pasos) {
      expect(p.borrar).toMatch(/^DELETE FROM \w+ WHERE .+/)
      expect(p.contar).toMatch(/WHERE/)
    }
  })
  it('sólo se borra de las tablas de prueba, nunca de las que no son de prueba', () => {
    const tablas = pasos.map((p) => p.borrar.match(/^DELETE FROM (\w+)/)![1])
    expect(tablas).toEqual(['quiz_attempts', 'student_misconceptions', 'classroom_assignments', 'teacher_programs', 'users', 'users'])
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
    const p = pasos.find((x) => x.clave === 'docentes_aa4')!
    expect(p.borrar).toMatch(/NOT \(id LIKE ANY\(\$2\)\)/)
    expect(p.parametros[1]).toEqual(['stg-user-%', 'stg-demo-%', 'stg-v%', 'stg-admin-qa', 'eqb-%', 'eqc-%'])
    expect(p.parametros[0]).toBe('aa4-docente-%')
  })
  it('BV5 · invitados del portal: solo invitados sin reclamar, con más de 7 días, con materia del portal, y nunca un protegido', () => {
    const p = pasos.find((x) => x.clave === 'invitados_portal')!
    expect(p.borrar).toMatch(/is_guest = TRUE/)
    expect(p.borrar).toMatch(/claimed_by_user_id IS NULL/)
    expect(p.borrar).toMatch(/make_interval\(days => 7\)/)
    expect(p.borrar).toMatch(/programa_compartido_id IS NOT NULL/)
    expect(p.borrar).toMatch(/NOT \(id LIKE ANY\(\$1\)\)/)
    expect(p.parametros).toEqual([['stg-user-%', 'stg-demo-%', 'stg-v%', 'stg-admin-qa', 'eqb-%', 'eqc-%']])
  })
  it('el conteo usa la misma condición que el borrado', () => {
    for (const p of pasos) expect(p.contar.split('WHERE')[1].trim()).toBe(p.borrar.split('WHERE')[1].trim())
  })
})

describe('limpiar-staging-e2e · CS1 · tareas «E2E · » en grupos del seed', () => {
  const p = pasosDeLimpieza().find((x) => x.clave === 'tareas_e2e')!
  it('entra la tarea de un cuestionario «E2E · » en un grupo de un docente del seed y con más de 24 h', () => {
    expect(p.parametros).toEqual(['E2E · %', ['stg-user-%', 'stg-demo-%', 'stg-v%', 'stg-admin-qa', 'eqb-%', 'eqc-%']])
    expect(p.borrar).toMatch(/title LIKE \$1/)
    expect(p.borrar).toMatch(/teacher_id LIKE ANY\(\$2\)/)
    expect(p.borrar).toMatch(/created_at < now\(\) - make_interval\(hours => 24\)/)
  })
  it('no entra «Prueba M1 · sin conexión» ni nada sin el prefijo, ni una tarea de 2 h', () => {
    expect(esMateriaE2E('Prueba M1 · sin conexión')).toBe(false)
    expect(p.parametros[0]).toBe('E2E · %')
    expect(esMasViejoQue(hace(24.5), ahora, HORAS_MINIMAS_DE_MATERIA)).toBe(true)
    expect(esMasViejoQue(hace(2), ahora, HORAS_MINIMAS_DE_MATERIA)).toBe(false)
  })
})

describe('limpiar-staging-e2e · un e2e en curso', () => {
  it('la guardia mira los aa4-docente-* de los últimos 10 minutos', () => {
    expect(SQL_E2E_EN_CURSO).toMatch(/aa4-docente-%/)
    expect(SQL_E2E_EN_CURSO).toMatch(/mins => 10/)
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
    const marcador = (environment: string, originHost: string | null = null) => ({ environment, host: 'ep-x-pooler.neon.tech', originHost })
    expect(() => exigirMarcadorStaging(marcador('production'))).toThrow(/no se limpia nada/)
    expect(() => exigirMarcadorStaging(marcador('development'))).toThrow()
    expect(() => exigirMarcadorStaging(marcador('staging'))).not.toThrow()
    // el origin_host: el mismo host (con o sin -pooler) pasa; otro host, no
    expect(() => exigirMarcadorStaging(marcador('staging', 'ep-x.neon.tech'))).not.toThrow()
    expect(() => exigirMarcadorStaging(marcador('staging', 'ep-otro.neon.tech'))).toThrow(/origin_host/)
  })
})

describe('limpiar-staging-e2e · correrLimpieza con un destino falso', () => {
  /** Un destino que anota todo lo que se le consulta. `enCurso` = docentes aa4 de los últimos 10 minutos. */
  const destino = (opciones: { environment?: string; originHost?: string | null; enCurso?: number; isRealProduction?: boolean } = {}) => {
    const { environment = 'staging', originHost = 'ep-x.neon.tech', enCurso = 0, isRealProduction = false } = opciones
    const query = vi.fn(async (texto: string) => {
      if (/FROM deployment_env/.test(texto)) return [{ origin_host: originHost }]
      if (texto === SQL_E2E_EN_CURSO) return [{ n: enCurso }]
      return [{ n: 3 }]
    })
    const transaction = vi.fn(async () => [])
    return { sql: { query, transaction }, environment, host: 'ep-x-pooler.neon.tech', isRealProduction, query, transaction }
  }
  const sinLog = () => {}

  it('con el marcador en production no se llama a query ni a la transacción', async () => {
    const d = destino({ environment: 'production' })
    await expect(correrLimpieza(d, true, sinLog)).rejects.toThrow(/no se limpia nada/)
    expect(d.query).not.toHaveBeenCalled()
    expect(d.transaction).not.toHaveBeenCalled()
  })
  it('con otro origin_host sólo se lee el marcador: no se cuenta ni se borra nada', async () => {
    const d = destino({ originHost: 'ep-otro.neon.tech' })
    await expect(correrLimpieza(d, true, sinLog)).rejects.toThrow(/origin_host/)
    expect(d.query).toHaveBeenCalledTimes(1)
    expect(d.transaction).not.toHaveBeenCalled()
  })
  it('el modo seco cuenta y no borra', async () => {
    const d = destino()
    await correrLimpieza(d, false, sinLog)
    expect(d.query.mock.calls.some(([t]) => /^DELETE|^DO/.test(t))).toBe(false)
  })
  it('con un e2e en curso no se aplica', async () => {
    const d = destino({ enCurso: 2 })
    await expect(correrLimpieza(d, true, sinLog)).rejects.toThrow(/e2e puede estar corriendo/)
    expect(d.transaction).not.toHaveBeenCalled()
  })
  it('al aplicar, la guardia es la primera sentencia de la transacción y siguen los seis DELETE', async () => {
    const d = destino()
    await correrLimpieza(d, true, sinLog)
    const sentencias = d.query.mock.calls.map(([t]) => t).filter((t) => /^DELETE|^DO/.test(t))
    expect(sentencias[0]).toBe(SQL_GUARDIA_E2E_EN_CURSO)
    expect(sentencias[0]).toMatch(/RAISE EXCEPTION/)
    expect(sentencias.slice(1).every((t) => t.startsWith('DELETE FROM'))).toBe(true)
    expect(sentencias).toHaveLength(7)
    expect(d.transaction).toHaveBeenCalledTimes(1)
  })
})
