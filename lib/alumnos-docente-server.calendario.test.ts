import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQC8.5 · El tema que se dice en un examen sale de la materia de ese examen. El nivel del tema no cambia. */
const m = vi.hoisted(() => ({
  miembros: [] as Record<string, unknown>[],
  fichas: [] as Record<string, unknown>[],
  consultaDeFichas: '',
  intentos: [] as Record<string, unknown>[],
}))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray) => {
    const t = partes.join('?').replace(/\s+/g, ' ')
    if (t.includes('FROM fichas_alumno f')) {
      m.consultaDeFichas = t
      return m.fichas
    }
    if (t.includes('m.display_name, m.fecha_examen')) return m.miembros
    if (t.includes('AS respuestas')) return m.intentos
    return []
  }),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { leerExamenesCercanos, leerTemas } from './alumnos-docente-server'
import { flojosPorMateria } from './alumnos-docente'

const MATE = 100
const LENGUA = 200
const intento = (id: number, materia_id: number, tema: string, bien: number, mal: number) => ({
  id, user_id: 'u1', assignment_id: null, materia_id, topics: [tema], correct_answers: bien, total_questions: bien + mal,
  ungraded_answers: 0, dia: '2026-12-01', respuestas: [{ t: tema, c: true, n: bien }, { t: tema, c: false, n: mal }].filter((r) => r.n > 0),
})
const ahora = new Date('2026-12-09T13:00:00Z')
const miembro = (fecha: string, materia_id: number) => ({ user_id: 'u1', display_name: 'Juan', fecha, materia_id })
const temaDe = async () => (await leerExamenesCercanos('doc', ahora))[0].tema

beforeEach(() => {
  m.miembros = []
  m.fichas = []
  m.intentos = [intento(1, MATE, 'Fracciones', 1, 7)]
})

describe('leerExamenesCercanos: el tema es de la materia del examen', () => {
  it('el examen de Lengua no dice que flojea un tema de Matemática', async () => {
    m.miembros = [miembro('2026-12-11', LENGUA)]
    expect(await temaDe()).toBeNull()
  })
  it('el de Matemática, sí', async () => {
    m.miembros = [miembro('2026-12-11', MATE)]
    expect(await temaDe()).toBe('Fracciones')
  })
  it('manda la materia de la fecha más cercana', async () => {
    m.intentos.push(intento(2, LENGUA, 'Sujeto', 0, 6))
    m.miembros = [miembro('2026-12-14', MATE), miembro('2026-12-11', LENGUA)]
    expect(await temaDe()).toBe('Sujeto')
  })
  // La regla corre en Postgres: acá se fija la forma de la consulta.
  it('la materia de la ficha vale solo si la cursa en un grupo abierto de esta docente; si no, la única que cursa', async () => {
    await temaDe().catch(() => {})
    expect(m.consultaDeFichas).toContain('WHEN bool_or(c.teacher_program_id = f.materia_id) THEN f.materia_id')
    expect(m.consultaDeFichas).toContain('WHEN COUNT(DISTINCT c.teacher_program_id) = 1 THEN MIN(c.teacher_program_id)')
    expect(m.consultaDeFichas).not.toContain('COALESCE(f.materia_id')
  })
  it('una fecha sin materia conocida no dice ningún tema', async () => {
    m.fichas = [{ user_id: 'u1', invitation_id: null, fecha: '2026-12-11', nombre: 'Juan', materia_id: null }]
    expect(await temaDe()).toBeNull()
  })
})

describe('leerTemas y flojosPorMateria', () => {
  it('el nivel junta las materias como antes; los flojos de cada examen, no', async () => {
    m.intentos = [intento(1, MATE, 'Vectores', 1, 7), intento(2, LENGUA, 'Vectores', 8, 0)]
    const temas = (await leerTemas('doc', 'u1')).get('u1')!
    expect(temas.map((t) => [t.tema, t.correctas, t.calificadas])).toEqual([['Vectores', 9, 16]])
    expect(flojosPorMateria(temas, [MATE, LENGUA])).toEqual({ [MATE]: ['Vectores'], [LENGUA]: [] })
  })
})
