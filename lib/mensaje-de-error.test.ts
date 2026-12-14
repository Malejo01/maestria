import { describe, expect, it } from 'vitest'
import { esErrorDeRed, textoDelError } from './mensaje-de-error'
import { ERRORES } from './textos'

describe('AG5 · textoDelError', () => {
  it('un mensaje en castellano que mandó el servidor se muestra tal cual', () => {
    expect(textoDelError(new Error('Ese código no existe. Revisalo con tu profe.'))).toBe('Ese código no existe. Revisalo con tu profe.')
    expect(textoDelError(new Error('Ya tenés 2 alumnos particulares.'), 'otro')).toBe('Ya tenés 2 alumnos particulares.')
  })

  it('los cortes de red dicen «no pudimos conectarnos»', () => {
    for (const m of ['Failed to fetch', 'NetworkError when attempting to fetch resource.', 'Load failed', 'fetch failed', 'net::ERR_INTERNET_DISCONNECTED']) {
      expect(textoDelError(new TypeError(m), 'x')).toBe(ERRORES.sinConexion)
    }
  })

  it('lo técnico no llega a la persona: se usa la alternativa', () => {
    for (const m of [
      'HTTP 500',
      'Unexpected token < in JSON at position 0',
      "Cannot read properties of undefined (reading 'x')",
      'Internal Server Error',
      '<!DOCTYPE html><html>',
      'Request failed with status code 502',
      'undefined',
      'The operation was aborted',
    ]) {
      expect(textoDelError(new Error(m), 'Probá de nuevo.')).toBe('Probá de nuevo.')
    }
  })

  it('los mensajes en castellano pasan aunque contengan palabras que también son técnicas', () => {
    for (const m of [
      'Error al guardar la nota.',
      'El archivo JSON no es válido.',
      'No se pudo abortar el envío.',
      'Ese grupo es prohibido para invitados (forbidden).',
      'Tenés que iniciar sesión: no estás autorizado.',
      'La materia no se encontró.',
      'Falta el nombre del alumno.',
    ]) {
      expect(textoDelError(new Error(m), 'Probá de nuevo.')).toBe(m)
    }
  })

  it('una marca de sistema se descarta aunque venga con castellano alrededor', () => {
    expect(textoDelError(new Error('Falló el pedido: HTTP 502'), 'Probá de nuevo.')).toBe('Probá de nuevo.')
    expect(textoDelError(new Error('No se pudo: TypeError x is undefined'), 'Probá de nuevo.')).toBe('Probá de nuevo.')
  })

  it('lo que no es un Error (o viene vacío) usa la alternativa, y sin alternativa el genérico', () => {
    expect(textoDelError(undefined, 'A')).toBe('A')
    expect(textoDelError({ x: 1 }, 'A')).toBe('A')
    expect(textoDelError(new Error('   '), 'A')).toBe('A')
    expect(textoDelError(new Error('HTTP 500'))).toBe(ERRORES.generico)
  })

  it('los textos de ERRORES van en voseo y no llevan jerga', () => {
    const todos = JSON.stringify(ERRORES)
    expect(todos).not.toMatch(/\b(HTTP|IA|token|prompt|error desconocido)\b/i)
    expect(todos).not.toMatch(/\b(intenta|vuelve|revisa tu)\b/i)
  })
})

describe('AG5 · ERRORES.guardarCuestionario.detalle', () => {
  const corto = 'Seguí en esta pantalla y probá de nuevo: lo que armaste sigue acá.'
  it('sin motivo útil, queda la frase corta (no repite el genérico)', () => {
    expect(ERRORES.guardarCuestionario.detalle()).toBe(corto)
    expect(ERRORES.guardarCuestionario.detalle(ERRORES.generico)).toBe(corto)
  })
  it('con un motivo propio, va primero con un solo punto', () => {
    expect(ERRORES.guardarCuestionario.detalle('Llegaste al tope de tu plan.')).toBe(`Llegaste al tope de tu plan. ${corto}`)
    expect(ERRORES.guardarCuestionario.detalle('Llegaste al tope de tu plan')).toBe(`Llegaste al tope de tu plan. ${corto}`)
    expect(ERRORES.guardarCuestionario.detalle('¿Seguro?!')).not.toMatch(/[.!?]{2}/)
  })
})

describe('LS491 · esErrorDeRed', () => {
  it('es verdadero para los cortes de red y solo para ellos', () => {
    for (const m of ['Failed to fetch', 'Load failed', 'net::ERR_INTERNET_DISCONNECTED', 'NetworkError when attempting to fetch resource.']) {
      expect(esErrorDeRed(new Error(m)), m).toBe(true)
    }
    expect(esErrorDeRed('Failed to fetch')).toBe(true)
    for (const c of [new Error('Ese código no existe.'), new Error('HTTP 500'), '', null, undefined, 42]) expect(esErrorDeRed(c)).toBe(false)
  })
  it('textoDelError dice «sin conexión» exactamente cuando esErrorDeRed es verdadero', () => {
    for (const c of [new Error('Failed to fetch'), new Error('Ese código no existe.'), new Error('HTTP 500')]) {
      expect(textoDelError(c, '') === ERRORES.sinConexion).toBe(esErrorDeRed(c))
    }
  })
})
