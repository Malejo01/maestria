import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS320 · `leerTemas` trae las respuestas de CADA intento del docente (todos sus alumnos, toda su historia). Antes mandaba
 * una fila por respuesta (`json_agg` de `{t, c}`); ahora la base las junta por tema y acierto (`{t, c, n}`), así que lo que
 * viaja crece con los temas del intento y no con sus preguntas. El resultado que ve la docente no cambia: estos tests lo fijan
 * con las respuestas sueltas (el formato viejo, que se sigue entendiendo) y con las juntas.
 */
const m = vi.hoisted(() => ({ filas: [] as Record<string, unknown>[], consultas: [] as string[] }))

vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray) => {
    m.consultas.push(partes.join('?'))
    return m.filas
  }),
}))

import { leerTemas } from './alumnos-docente-server'

const intento = (id: number, userId: string, topics: string[], respuestas: unknown[], extra: Record<string, unknown> = {}) => ({
  id, user_id: userId, assignment_id: extra.assignment_id ?? null, topics, correct_answers: 0, total_questions: respuestas.length, ungraded_answers: 0,
  dia: '2026-12-01', respuestas, ...extra,
})

/** Las mismas respuestas, sueltas (una por pregunta) y juntas (una por tema y acierto). */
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

async function temasCon(respuestas: unknown[], topics = ['Fracciones', 'Decimales']) {
  m.filas = [intento(1, 'a', topics, respuestas, { assignment_id: 4 }), intento(2, 'a', topics, respuestas)]
  const porAlumno = await leerTemas('docente-1')
  return porAlumno.get('a')
}

beforeEach(() => {
  m.filas = []
  m.consultas = []
})

describe('leerTemas', () => {
  it('con las respuestas sueltas: el acierto de cada tema sale de las respuestas (resultado fijado)', async () => {
    const temas = await temasCon(SUELTAS)
    expect(temas?.map((t) => [t.tema, t.correctas, t.calificadas])).toEqual([
      ['Decimales', 6, 8],
      ['Fracciones', 4, 6],
    ])
  })

  it('con las respuestas juntas por tema y acierto: el mismo resultado exacto', async () => {
    expect(await temasCon(JUNTAS)).toEqual(await temasCon(SUELTAS))
  })

  it('el criterio de «se ubican menos de la mitad» cuenta las respuestas, no los grupos', async () => {
    // 1 ubicada de 5 corregidas: no alcanza, el intento entero cuenta para cada tema (el respaldo).
    const sueltas = [{ t: 'Fracciones', c: true }, ...Array.from({ length: 4 }, () => ({ t: 'Otro tema', c: false }))]
    const juntas = [{ t: 'Fracciones', c: true, n: 1 }, { t: 'Otro tema', c: false, n: 4 }]
    expect(await temasCon(juntas, ['Fracciones'])).toEqual(await temasCon(sueltas, ['Fracciones']))
  })

  it('la consulta junta las respuestas en la base (GROUP BY), una fila por tema y acierto', async () => {
    await temasCon(JUNTAS)
    const texto = m.consultas[0].replace(/\s+/g, ' ')
    expect(texto).toMatch(/GROUP BY q\.topic_name, q\.is_correct/)
    expect(texto).toMatch(/COUNT\(\*\)/)
  })
})

describe('EQC8.3 · de dónde sale el nivel (tareas y práctica)', () => {
  const si = (n: number) => ({ t: 'Fracciones', c: true, n })
  const no = (n: number) => ({ t: 'Fracciones', c: false, n })
  const tema = async (filas: Record<string, unknown>[]) => {
    m.filas = filas
    return (await leerTemas('docente-1', 'a')).get('a')![0]
  }
  const sin = { t: 'Fracciones', c: null, n: 3 }

  it('las dos cuentas suman las respuestas que cuentan para el nivel, sin las sin corregir', async () => {
    const t = await tema([
      intento(1, 'a', ['Fracciones'], [si(1), no(5), sin], { assignment_id: 4 }),
      intento(2, 'a', ['Fracciones'], [si(8), no(1)]),
    ])
    expect(t.fuentes).toEqual({ diagnostico: { correctas: 0, calificadas: 0 }, tareas: { correctas: 1, calificadas: 6 }, practica: { correctas: 8, calificadas: 9 } })
    expect([t.correctas, t.calificadas]).toEqual([9, 15])
    expect(m.consultas).toHaveLength(1)
  })

  it('con una sola fuente, la otra queda en cero; un intento sin tema por respuesta reparte igual que el nivel', async () => {
    const t = await tema([
      intento(1, 'a', ['Fracciones'], [], { assignment_id: 4, correct_answers: 2, total_questions: 5, ungraded_answers: 1 }),
    ])
    expect(t.fuentes).toEqual({ diagnostico: { correctas: 0, calificadas: 0 }, tareas: { correctas: 2, calificadas: 4 }, practica: { correctas: 0, calificadas: 0 } })
    expect([t.correctas, t.calificadas]).toEqual([2, 4])
  })

  it('la lista de Mis alumnos (todos) no las lleva', async () => {
    m.filas = [intento(1, 'a', ['Fracciones'], [si(1)])]
    expect((await leerTemas('docente-1')).get('a')![0]).not.toHaveProperty('fuentes')
  })
})

describe('EQC8.3 · el diagnóstico va aparte', () => {
  it('las tres cuentas suman las respuestas del nivel, con la misma consulta', async () => {
    const r = (c: boolean, n: number) => ({ t: 'Fracciones', c, n })
    m.filas = [
      intento(1, 'a', ['Fracciones'], [r(true, 1), r(false, 5)], { assignment_id: 4, es_diagnostico: true }),
      intento(2, 'a', ['Fracciones'], [r(true, 2), r(false, 1)], { assignment_id: 5, es_diagnostico: false }),
      intento(3, 'a', ['Fracciones'], [r(true, 8), r(false, 1)]),
    ]
    const t = (await leerTemas('docente-1', 'a')).get('a')![0]
    expect(t.fuentes).toEqual({
      diagnostico: { correctas: 1, calificadas: 6 },
      tareas: { correctas: 2, calificadas: 3 },
      practica: { correctas: 8, calificadas: 9 },
    })
    expect([t.correctas, t.calificadas]).toEqual([11, 18])
    expect(m.consultas).toHaveLength(1)
    const texto = m.consultas[0].replace(/\s+/g, ' ')
    expect(texto).toMatch(/LEFT JOIN classroom_assignments a ON a\.id = att\.assignment_id/)
    expect(texto).toMatch(/LEFT JOIN teacher_quizzes q ON q\.id = a\.teacher_quiz_id/)
    expect(texto).toMatch(/AS es_diagnostico/)
  })
})
