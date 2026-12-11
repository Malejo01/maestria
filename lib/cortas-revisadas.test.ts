import { describe, expect, it } from 'vitest'
import {
  LARGO_NOTA,
  corregidaPorLaIa,
  esperaRevision,
  esValoracion,
  estadoDeLaCorta,
  leerCorreccionIa,
  leerMarcaDelDocente,
  limpiarNota,
  payloadConCorreccionIa,
  payloadRevisado,
  recalcularIntentoRevisado,
  valeComoAcierto,
  valoracionInicial,
} from './cortas-revisadas'

describe('BO3 · valoración de la docente', () => {
  it('solo Bien, Mal y Parcial; Parcial cuenta como acierto, como cuando la IA dice Parcial', () => {
    expect(esValoracion('bien')).toBe(true)
    expect(esValoracion('mal')).toBe(true)
    expect(esValoracion('parcial')).toBe(true)
    expect(esValoracion('Bien')).toBe(false)
    expect(esValoracion(null)).toBe(false)
    expect(valeComoAcierto('bien')).toBe(true)
    expect(valeComoAcierto('parcial')).toBe(true)
    expect(valeComoAcierto('mal')).toBe(false)
  })

  it('la nota para el alumno: texto sin controles, recortado, o null si queda vacía', () => {
    expect(limpiarNota('  Casi: faltó el signo.  ')).toBe('Casi: faltó el signo.')
    expect(limpiarNota('')).toBeNull()
    expect(limpiarNota('   ')).toBeNull()
    expect(limpiarNota(undefined)).toBeNull()
    expect(limpiarNota(42)).toBeNull()
    expect(limpiarNota('a\u0000b\u0007c')).toBe('abc')
    expect(limpiarNota('x'.repeat(LARGO_NOTA + 50))).toHaveLength(LARGO_NOTA)
  })
})

describe('BO3 · el payload', () => {
  const ahora = new Date('2026-12-10T22:00:00Z')

  it('revisar deja el texto del alumno y las aceptadas, y marca la corrección de la docente', () => {
    const viejo = { selectedText: 'x = 2', acceptedAnswers: ['2'], correccionIa: { isCorrect: false, feedback: 'Falta el procedimiento.' } }
    const nuevo = payloadRevisado(viejo, 'parcial', 'Bien el resultado.', ahora)
    expect(nuevo.selectedText).toBe('x = 2')
    expect(nuevo.acceptedAnswers).toEqual(['2'])
    expect(nuevo.correccionIa).toEqual({ isCorrect: false, feedback: 'Falta el procedimiento.' })
    expect(nuevo.corregidaPorDocente).toEqual({ valoracion: 'parcial', nota: 'Bien el resultado.', el: '2026-12-10T22:00:00.000Z' })
  })

  it('una corta que quedó sin calificar deja de estarlo al revisarla', () => {
    const nuevo = payloadRevisado({ selectedText: 'a', gradingStatus: 'ungraded', gradingReason: 'ai_unavailable' }, 'mal', null, ahora)
    expect('gradingStatus' in nuevo).toBe(false)
    expect('gradingReason' in nuevo).toBe(false)
    expect((nuevo.corregidaPorDocente as { nota: unknown }).nota).toBeNull()
  })

  it('revisar dos veces es idempotente: la segunda reemplaza a la primera y no acumula', () => {
    const una = payloadRevisado({ selectedText: 'a' }, 'bien', 'ok', ahora)
    const dos = payloadRevisado(una, 'bien', 'ok', ahora)
    expect(dos).toEqual(una)
    const cambio = payloadRevisado(una, 'mal', null, ahora)
    expect(leerMarcaDelDocente(cambio)).toEqual({ valoracion: 'mal', nota: null, el: ahora.toISOString() })
  })

  it('un payload nulo o raro no rompe', () => {
    expect(payloadRevisado(null, 'bien', null, ahora).corregidaPorDocente).toBeTruthy()
    expect(payloadRevisado('basura' as unknown as Record<string, unknown>, 'bien', null, ahora).corregidaPorDocente).toBeTruthy()
  })

  it('la corrección de la IA se guarda con su motivo recortado; sin motivo queda en null', () => {
    const p = payloadConCorreccionIa({ selectedText: 'a' }, true, 'Muy bien.')
    expect(leerCorreccionIa(p)).toEqual({ isCorrect: true, feedback: 'Muy bien.' })
    expect(leerCorreccionIa(payloadConCorreccionIa({ selectedText: 'a' }, false, null))).toEqual({ isCorrect: false, feedback: null })
    expect(leerCorreccionIa(payloadConCorreccionIa({}, true, 'y'.repeat(5000)))?.feedback?.length).toBeLessThanOrEqual(600)
    expect(leerCorreccionIa({ selectedText: 'a' })).toBeNull()
    expect(leerCorreccionIa(null)).toBeNull()
  })

  it('leer la marca ignora lo que no tiene la forma', () => {
    expect(leerMarcaDelDocente({ corregidaPorDocente: { valoracion: 'otra' } })).toBeNull()
    expect(leerMarcaDelDocente({ corregidaPorDocente: 'x' })).toBeNull()
    expect(leerMarcaDelDocente({})).toBeNull()
  })
})

describe('BO3 · en qué estado está cada corta', () => {
  it('revisada, corregida por la IA, sin calificar, o resuelta sola', () => {
    expect(estadoDeLaCorta({ corregidaPorDocente: { valoracion: 'bien', nota: null, el: 'x' } }, true)).toBe('revisada')
    expect(estadoDeLaCorta({ correccionIa: { isCorrect: false, feedback: null } }, false)).toBe('ia')
    expect(estadoDeLaCorta({ gradingStatus: 'ungraded' }, null)).toBe('sin-calificar')
    expect(estadoDeLaCorta({ selectedText: 'a' }, null)).toBe('sin-calificar')
    // Sin marca de IA: las de antes de esta migración. Una incorrecta se ofrece para revisar; una correcta se corrigió sola.
    expect(estadoDeLaCorta({ selectedText: 'a' }, false)).toBe('ia')
    expect(estadoDeLaCorta({ selectedText: 'a' }, true)).toBe('sola')
  })

  it('corregidaPorLaIa: lo que va a la lista de «para revisar»', () => {
    expect(corregidaPorLaIa({ correccionIa: { isCorrect: true, feedback: 'ok' } }, true)).toBe(true)
    expect(corregidaPorLaIa({ selectedText: 'a' }, true)).toBe(false)
  })
})

describe('BO3 · recalcular el intento sin cambiar de criterio', () => {
  // Misma cuenta que save-result: lo sin responder cuenta como error; lo sin calificar sale del denominador.
  it('cambiar una mala por una buena sube la nota', () => {
    const antes = recalcularIntentoRevisado({ total: 4, correctas: 2, sinCalificar: 0 })
    expect(antes).toMatchObject({ correctas: 2, incorrectas: 2, sinCalificar: 0, nota: 5, aprobado: false })
    const despues = recalcularIntentoRevisado({ total: 4, correctas: 3, sinCalificar: 0 })
    expect(despues).toMatchObject({ correctas: 3, incorrectas: 1, nota: 7.5, aprobado: true })
  })

  it('las preguntas sin responder cuentan como error (como en save-result)', () => {
    // 5 preguntas, respondió 3: 2 bien, 1 mal, 2 sin responder. Pasa la 1 mal a bien.
    expect(recalcularIntentoRevisado({ total: 5, correctas: 3, sinCalificar: 0 })).toMatchObject({ incorrectas: 2, nota: 6 })
  })

  it('las sin calificar no suman ni restan', () => {
    expect(recalcularIntentoRevisado({ total: 4, correctas: 1, sinCalificar: 2 })).toMatchObject({ incorrectas: 1, nota: 5 })
  })

  it('todo sin calificar da 0 y no divide por cero', () => {
    expect(recalcularIntentoRevisado({ total: 2, correctas: 0, sinCalificar: 2 })).toMatchObject({ nota: 0, aprobado: false })
  })

  it('cifras incoherentes se acotan: nunca incorrectas negativas', () => {
    expect(recalcularIntentoRevisado({ total: 2, correctas: 3, sinCalificar: 0 }).incorrectas).toBe(0)
  })
})

describe('BO3b · qué espera revisión y con qué viene marcada', () => {
  it('esperan: sin calificar y lo que la IA dio por malo; no: lo bueno ni lo ya revisado', () => {
    expect(esperaRevision({ estado: 'sin-calificar', correcta: null })).toBe(true)
    expect(esperaRevision({ estado: 'ia', correcta: false })).toBe(true)
    expect(esperaRevision({ estado: 'ia', correcta: true })).toBe(false)
    expect(esperaRevision({ estado: 'revisada', correcta: false })).toBe(false)
  })
  it('la valoración inicial: la de la docente, si no la de la IA, si no ninguna', () => {
    expect(valoracionInicial({ marca: { valoracion: 'parcial' }, correcta: true })).toBe('parcial')
    expect(valoracionInicial({ marca: null, correcta: false })).toBe('mal')
    expect(valoracionInicial({ marca: null, correcta: true })).toBe('bien')
    expect(valoracionInicial({ marca: null, correcta: null })).toBeNull()
  })
})
