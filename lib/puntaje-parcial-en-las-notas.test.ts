import { describe, expect, it } from 'vitest'
import { dominioPorTema, intentoDesdeFila } from './alumnos-docente'
import { payloadRevisado } from './cortas-revisadas'
import { separar } from './dos-poblaciones'
import { armarInforme } from './informe-familia'

/** EQE2.1 (revisión) · La misma nota en todas las pantallas cuando no sale de contar aciertos. */
const AHORA = new Date('2026-12-28T12:00:00Z')

describe('puntaje parcial, fuera del intento', () => {
  it('el informe para la familia dice 7,5 por un ensayo de 7,5, no 10', () => {
    const informe = armarInforme(
      { nombre: 'Ana Ruiz', materias: ['Lengua'], temas: [], intentos: [{ completadoEl: '2026-12-27T12:00:00Z', correctas: 1, calificadas: 1, ejercicios: 1, deTarea: true, asignacionId: 3, nota: 7.5 }] },
      '',
      AHORA,
    )
    expect(informe.notaDeTareas).toBe(7.5)
  })

  it('una nota de 2,5 con un intento que puede llegar a 5 todavía puede cambiar', () => {
    const base = { deTarea: true, asignacionId: 3, ejercicios: 2 }
    const r = separar([
      { ...base, correctas: 1, calificadas: 2, nota: 2.5 },
      { ...base, correctas: 0, calificadas: 1, nota: 0 },
    ])
    expect(r.tareas.porCorregir).toBe(1)
  })

  it('«Tu mejor vez» de un tema suma puntajes', () => {
    const fila = { id: 1, user_id: 'a', topics: ['Sumas'], correct_answers: 1, total_questions: 1, ungraded_answers: 0, respuestas: [{ t: 'Sumas', c: true, n: 1, p: 0.75 }] }
    expect(dominioPorTema([{ ...intentoDesdeFila(fila), materia: 'M', completadoEl: '' }])[0].max_score).toBe(7.5)
  })

  it('una «Parcial» de antes se puede dejar entera; una nueva no', () => {
    const vieja = { corregidaPorDocente: { valoracion: 'parcial', nota: null, el: 'x' } }
    expect(payloadRevisado(vieja, 'parcial', 'Bien pensado', AHORA, 1)).not.toHaveProperty('puntaje')
    expect(payloadRevisado(vieja, 'parcial', null, AHORA, 0.25)).toHaveProperty('puntaje', 0.25)
    expect(payloadRevisado({}, 'parcial', null, AHORA, 1)).toHaveProperty('puntaje', 0.5)
    expect(payloadRevisado({ ...vieja, puntaje: 0.25 }, 'parcial', null, AHORA, 1)).toHaveProperty('puntaje', 0.5)
  })
})
