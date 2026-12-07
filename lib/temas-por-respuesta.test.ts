import { describe, expect, it } from 'vitest'
import { armarTemas, dominioPorTema, intentoDesdeFila, ubicacionDeIntento, temaMasFlojoDe, temasDeIntentos, type IntentoParaTemas } from './alumnos-docente'

const A = 'Suma y resta de fracciones'
const B = 'Multiplicación de fracciones'
const C = 'Fracciones equivalentes'

const r = (topicName: string | null, correcta: boolean | null) => ({ topicName, correcta })

const intento = (parcial: Partial<IntentoParaTemas>): IntentoParaTemas => ({
  userId: 'u1', assignmentId: null, dia: '2026-12-01', temas: [A, B, C], correctas: 7, calificadas: 10, respuestas: [], ...parcial,
})

describe('temasDeIntentos (AU6a)', () => {
  it('un intento de 3 temas con resultados distintos: cada tema con lo suyo', () => {
    const respuestas = [r(A, true), r(A, true), r(B, true), r(B, false), r(B, false), r(C, false), r(C, false)]
    const temas = armarTemas(temasDeIntentos([intento({ respuestas })]).get('u1')!)
    const por = Object.fromEntries(temas.map((t) => [t.tema, [t.correctas, t.calificadas]]))
    expect(por).toEqual({ [A]: [2, 2], [B]: [1, 3], [C]: [0, 2] })
  })

  it('el tema más flojo sale de lo suyo, no del 7 de 10 del intento', () => {
    const respuestas = [
      ...Array(5).fill(r(A, true)), ...Array(2).fill(r(B, true)), ...Array(3).fill(r(B, false)), ...Array(5).fill(r(C, false)),
    ]
    const temas = armarTemas(temasDeIntentos([intento({ respuestas, correctas: 7, calificadas: 15 })]).get('u1')!)
    expect(temas.find((t) => t.tema === C)?.estado).toBe('flojo')
    expect(temaMasFlojoDe(temas)?.tema).toBe(C)
  })

  it('mismo tema con mayúsculas o tildes distintas: un solo tema', () => {
    const a = intento({ temas: [A], respuestas: [r(A, true), r(A, false)] })
    const b = intento({ temas: [A.toUpperCase()], respuestas: [r(null, true)], assignmentId: 4 })
    const temas = temasDeIntentos([a, b]).get('u1')!
    expect(temas).toHaveLength(1)
    expect(temas[0]).toMatchObject({ correctas: 2, calificadas: 3 })
    expect(temas[0].origen).toEqual({ tareas: 1, practicas: 1, fechas: ['2026-12-01'] })
  })

  it('un solo tema en el intento: las respuestas sin nombre cuentan para él; las sin corregir, no', () => {
    const temas = temasDeIntentos([intento({ temas: [A], respuestas: [r('algo de la IA', true), r(null, false), r(null, null)] })]).get('u1')!
    expect(temas[0]).toMatchObject({ correctas: 1, calificadas: 2 })
  })

  it('sin respuestas ubicables (datos viejos) usa el total del intento, como antes', () => {
    const temas = temasDeIntentos([intento({ respuestas: [r('x', true), r('y', false)] }), intento({ temas: [A], respuestas: [] })]).get('u1')!
    const a = temas.find((t) => t.tema === A)!
    expect(a).toMatchObject({ correctas: 14, calificadas: 20 })
    expect(temas.find((t) => t.tema === B)).toMatchObject({ correctas: 7, calificadas: 10 })
  })

  it('cuenta tareas distintas y prácticas, y no mezcla alumnos', () => {
    const t = temasDeIntentos([
      intento({ temas: [A], assignmentId: 1, dia: '2026-12-01', respuestas: [r(null, true)] }),
      intento({ temas: [A], assignmentId: 1, dia: '2026-12-02', respuestas: [r(null, true)] }),
      intento({ temas: [A], assignmentId: null, dia: '2026-12-03', respuestas: [r(null, true)] }),
      intento({ userId: 'u2', temas: [A], respuestas: [r(null, false)] }),
    ])
    expect(t.get('u1')![0].origen).toEqual({ tareas: 1, practicas: 1, fechas: ['2026-12-01', '2026-12-02', '2026-12-03'] })
    expect(t.get('u2')![0]).toMatchObject({ correctas: 0, calificadas: 1 })
  })

  it('intentoDesdeFila lee el json de la consulta', () => {
    const i = intentoDesdeFila({ user_id: 'u', assignment_id: null, topics: [A], correct_answers: 1, total_questions: 3, ungraded_answers: 1, dia: '2026-12-01', respuestas: [{ t: A, c: true }, { t: null, c: null }] })
    expect(i).toMatchObject({ calificadas: 2, assignmentId: null, respuestas: [{ topicName: A, correcta: true }, { topicName: null, correcta: null }] })
  })
})

describe('dominioPorTema (AU6a, lado del alumno)', () => {
  it('la mejor nota de cada tema sale de sus respuestas, no del intento entero', () => {
    const respuestas = [r(A, true), r(A, true), r(B, true), r(B, false), r(B, false), r(C, false), r(C, false)]
    const lista = dominioPorTema([{ ...intento({ respuestas }), materia: 'Matemática', completadoEl: '2026-12-01T10:00:00.000Z' }])
    const por = Object.fromEntries(lista.map((t) => [t.topic_name, t.max_score]))
    expect(por[A]).toBe(10)
    expect(por[B]).toBeCloseTo(3.33, 1)
    expect(por[C]).toBe(0)
  })

  it('toma el mejor intento, cuenta intentos y la última fecha; junta mayúsculas', () => {
    const lista = dominioPorTema([
      { ...intento({ temas: [A], respuestas: [r(null, false), r(null, true)] }), materia: 'M', completadoEl: '2026-12-01T10:00:00.000Z' },
      { ...intento({ temas: [A.toUpperCase()], respuestas: [r(null, true), r(null, true)] }), materia: 'M', completadoEl: '2026-12-03T10:00:00.000Z' },
    ])
    expect(lista).toHaveLength(1)
    expect(lista[0]).toMatchObject({ max_score: 10, attempts_count: 2, last_attempt_at: '2026-12-03T10:00:00.000Z' })
  })
})

describe('umbral de ubicación (AU6a)', () => {
  it('caso asimétrico: pocas respuestas ubicadas, todas mal, usa el total del intento', () => {
    const respuestas = [r(A, false), r(A, false), ...Array.from({ length: 10 }, () => r('texto libre de la IA', true))]
    const i = intento({ respuestas, correctas: 10, calificadas: 12 })
    expect(ubicacionDeIntento(i)).toEqual({ corregidas: 12, ubicadas: 2 })
    const temas = temasDeIntentos([i]).get('u1')!
    for (const t of temas) expect(t).toMatchObject({ correctas: 10, calificadas: 12 })
  })

  it('con la mitad o más ubicada, reparte por respuestas', () => {
    const respuestas = [r(A, false), r(A, false), r(B, true), r('libre', true)]
    const temas = temasDeIntentos([intento({ respuestas })]).get('u1')!
    expect(temas.find((t) => t.tema === A)).toMatchObject({ correctas: 0, calificadas: 2 })
  })

  it('dominioPorTema: un tema sin respuestas corregidas no se emite', () => {
    const lista = dominioPorTema([{ ...intento({ respuestas: [r(A, true), r(A, true), r(B, true)] }), materia: 'M', completadoEl: '2026-12-01T10:00:00.000Z' }])
    expect(lista.map((t) => t.topic_name).sort()).toEqual([A, B].sort())
  })
})
