import { readFileSync } from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS320b · Lo mismo que LS320 (`leerTemas`) para las otras tres lecturas que traían un `json_agg` por pregunta: el historial del
 * alumno (dominio por tema), el progreso del alumno y la evidencia del muro. Las tres usan `respuestas` solo para CONTAR por
 * tema (`ubicacionDeIntento` y `repartirIntento`); ni el orden, ni la lista de preguntas, ni «Ya lo dominás» las leen una por
 * una. Estos tests fijan que el resultado es el mismo con las sueltas (formato viejo) que con las juntas `{t, c, n}`.
 */
const m = vi.hoisted(() => ({ filas: [] as Record<string, unknown>[], consultas: [] as string[] }))

vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray) => {
    m.consultas.push(partes.join('?').replace(/\s+/g, ' '))
    return m.filas
  }),
}))

import { dominioPorTema, intentoDesdeFila } from './alumnos-docente'
import { leerEvidencia } from './evidencia-del-muro-server'
import { leerIntentosDelAlumno, leerProgresoDelAlumno } from './progreso-del-alumno-server'

const SUELTAS = [
  { t: 'Fracciones', c: true }, { t: 'Fracciones', c: true }, { t: 'Fracciones', c: false },
  { t: 'Decimales', c: false }, { t: 'Decimales', c: true }, { t: 'Decimales', c: true }, { t: 'Decimales', c: true },
  { t: 'Fracciones', c: null }, { t: null, c: true },
]
const JUNTAS = [
  { t: 'Fracciones', c: true, n: 2 }, { t: 'Fracciones', c: false, n: 1 },
  { t: 'Decimales', c: false, n: 1 }, { t: 'Decimales', c: true, n: 3 },
  { t: 'Fracciones', c: null, n: 1 }, { t: null, c: true, n: 1 },
]
const intento = (id: number, respuestas: unknown[], extra: Record<string, unknown> = {}) => ({
  id, user_id: 'a', assignment_id: id === 1 ? 4 : null, subject: 'Matemática', topics: ['Fracciones', 'Decimales'], correct_answers: 0,
  total_questions: 9, ungraded_answers: 0, dia: '2026-12-01', completed_at: '2026-12-01T12:00:00Z', respuestas, ...extra,
})
const filasCon = (respuestas: unknown[]) => [intento(1, respuestas), intento(2, respuestas)]

beforeEach(() => {
  m.filas = []
  m.consultas = []
})

describe('LS320b · las respuestas juntas dan el mismo resultado', () => {
  it('dominio por tema del historial', () => {
    const de = (r: unknown[]) => dominioPorTema(filasCon(r).map((f) => ({ ...intentoDesdeFila(f), materia: 'Matemática', completadoEl: String(f.completed_at) })))
    const viejo = de(SUELTAS)
    expect(viejo.map((t) => [t.topic_name, t.max_score])).toEqual([['Decimales', 7.5], ['Fracciones', (10 * 2) / 3]])
    expect(de(JUNTAS)).toEqual(viejo)
  })

  it('progreso del alumno', async () => {
    m.filas = filasCon(SUELTAS)
    const viejo = await leerProgresoDelAlumno('a')
    expect(viejo.length).toBeGreaterThan(0)
    m.filas = filasCon(JUNTAS)
    expect(await leerProgresoDelAlumno('a')).toEqual(viejo)
    expect((await leerIntentosDelAlumno('a'))[0].respuestas.length).toBe(JUNTAS.length)
  })

  it('evidencia del muro', async () => {
    const leer = async (r: unknown[]) => {
      m.filas = filasCon(r)
      return leerEvidencia('docente-1')
    }
    const viejo = await leer(SUELTAS)
    expect(await leer(JUNTAS)).toEqual(viejo)
  })
})

describe('LS320b · las consultas juntan las respuestas en la base', () => {
  const RAIZ = path.resolve(__dirname, '..')
  const archivos = ['app/api/quiz/history/route.ts', 'lib/progreso-del-alumno-server.ts', 'lib/evidencia-del-muro-server.ts']
  for (const archivo of archivos) {
    it(`${archivo}: GROUP BY por tema y acierto, sin un json_agg por pregunta`, () => {
      const fuente = readFileSync(path.join(RAIZ, archivo), 'utf8').replace(/\s+/g, ' ')
      expect(fuente).toMatch(/GROUP BY q\.topic_name, q\.is_correct/)
      expect(fuente).toMatch(/'n', g\.n/)
      expect(fuente).not.toMatch(/json_build_object\('t', q\.topic_name, 'c', q\.is_correct\)/)
    })
  }
})
