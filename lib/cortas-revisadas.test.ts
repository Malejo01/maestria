import { describe, expect, it } from 'vitest'
import {
  LARGO_NOTA,
  esperaRevision,
  esperaRevisionDeLaFila,
  esValoracion,
  estadoDeLaCorta,
  leerCorreccionIa,
  leerMarcaDelDocente,
  limpiarNota,
  payloadRevisado,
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

  it('la corrección de la IA se lee con su motivo; sin motivo queda en null; sin la marca, null', () => {
    expect(leerCorreccionIa({ correccionIa: { isCorrect: true, feedback: 'Muy bien.' } })).toEqual({ isCorrect: true, feedback: 'Muy bien.' })
    expect(leerCorreccionIa({ correccionIa: { isCorrect: false, feedback: null } })).toEqual({ isCorrect: false, feedback: null })
    expect(leerCorreccionIa({ correccionIa: { isCorrect: 'x' } })).toBeNull()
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

describe('BO3d · una sola definición de «espera revisión»', () => {
  const marca = { corregidaPorDocente: { valoracion: 'bien', nota: null, el: 'x' } }
  // [payload, is_correct, espera]
  const CASOS: [string, unknown, boolean | null, boolean][] = [
    ['IA la dio por mala (con corrección guardada)', { correccionIa: { isCorrect: false, feedback: 'x' } }, false, true],
    ['incorrecta anterior a BO3, sin corrección de la IA', { selectedText: 'a' }, false, true],
    ['sin calificar con is_correct nulo', { gradingStatus: 'ungraded' }, null, true],
    ['sin calificar con is_correct falso', { gradingStatus: 'ungraded' }, false, true],
    ['la IA la dio por buena', { correccionIa: { isCorrect: true, feedback: null } }, true, false],
    ['la IA la dio por parcial y suma la mitad', { correccionIa: { isCorrect: true, feedback: null, parcial: true }, puntaje: 0.5 }, true, true],
    ['parcial de la IA de antes, que suma entera', { correccionIa: { isCorrect: true, feedback: null, parcial: true } }, true, false],
    ['correcta resuelta sola', { selectedText: 'a' }, true, false],
    ['ya revisada (aunque quede mala)', { ...marca }, false, false],
    ['ya revisada y buena', { ...marca }, true, false],
  ]

  it.each(CASOS)('%s', (_n, payload, correcta, espera) => {
    expect(esperaRevisionDeLaFila(payload, correcta)).toBe(espera)
    // La misma respuesta, ya armada para la pantalla (lista y pestaña): da lo mismo.
    const p = payload as { puntaje?: number }
    expect(esperaRevision({ estado: estadoDeLaCorta(payload, correcta), correcta, ia: leerCorreccionIa(payload), puntaje: p.puntaje })).toBe(espera)
  })

  it('la nota de la marca se limpia al leerla', () => {
    expect(leerMarcaDelDocente({ corregidaPorDocente: { valoracion: 'mal', nota: '  hola\u0000  ', el: 'x' } })?.nota).toBe('hola')
    expect(leerMarcaDelDocente({ corregidaPorDocente: { valoracion: 'mal', nota: 'x'.repeat(900), el: 'x' } })?.nota).toHaveLength(LARGO_NOTA)
  })
})
