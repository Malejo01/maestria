import { describe, expect, it } from 'vitest'
import { verificarPregunta, type Llamar } from './verificar-pregunta'
import { verificarExtraida, MOTIVO_SIN_EXPLICACION } from './verificar-extraida'
import { candidatasDe } from './extraer-preguntas'

/**
 * El verificador SIMULADO se comporta como el real: a ciegas contesta lo correcto y, en la coherencia,
 * dice «sí» sólo si hay una explicación que sostenga la clave (con la sección vacía no hay nada que sostener).
 */
const verificadorQueContestaLoCorrecto = (letra: string, registro: string[] = []): Llamar => async ({ tarea, prompt }) => {
  registro.push(tarea)
  if (tarea === 'resolver') return { objeto: { respuesta: letra, justificacion: 'hice la cuenta' } }
  const explicacion = prompt.split('Explicación:\n')[1]?.split('\n\n¿La explicación')[0] ?? ''
  return { objeto: { sostiene: explicacion.trim() !== '', motivo: explicacion.trim() ? 'sí' : 'no hay explicación' } }
}

// La forma real de la salida de `extraer-preguntas`: una opción múltiple con clave y SIN explicación.
const salida = {
  preguntas: [
    { tipo: 'multiple_choice', enunciado: '¿Cuánto es 3 + 5?', opciones: ['A) 6', 'B) 8', 'C) 9'], indiceCorrecta: 1, verdadero: null, numero: null, tolerancia: null, respuestaModelo: null, rubrica: null, explicacion: '', tema: 'Suma' },
    { tipo: 'true_false', enunciado: 'El 7 es un número primo.', opciones: null, indiceCorrecta: null, verdadero: true, numero: null, tolerancia: null, respuestaModelo: null, rubrica: null, explicacion: '', tema: 'Suma' },
    { tipo: 'numeric', enunciado: 'Resolvé 2x = 10. ¿Cuánto vale x?', opciones: null, indiceCorrecta: null, verdadero: null, numero: 5, tolerancia: null, respuestaModelo: null, rubrica: null, explicacion: '', tema: 'Suma' },
  ],
} as never

describe('una pregunta extraída (sin explicación) y el verificador', () => {
  const [mc, vf, num] = candidatasDe(salida, ['Suma']).candidatas.map((c) => c.pregunta)

  it('reproduce el bug: verificarPregunta directo la marca «mal» aunque la clave sea correcta', async () => {
    const r = await verificarPregunta(mc, { llamar: verificadorQueContestaLoCorrecto('B') })
    expect(r.estado).toBe('mal')
    expect(r.motivo).toMatch(/explicación no sostiene/)
  })

  it('con verificarExtraida las tres salen «ok» y no se consulta la coherencia', async () => {
    const llamadas: string[] = []
    expect((await verificarExtraida(mc, { llamar: verificadorQueContestaLoCorrecto('B', llamadas) })).estado).toBe('ok')
    expect((await verificarExtraida(vf, { llamar: verificadorQueContestaLoCorrecto('verdadero', llamadas) })).estado).toBe('ok')
    expect((await verificarExtraida(num, { llamar: verificadorQueContestaLoCorrecto('5', llamadas) })).estado).toBe('ok')
    expect(llamadas.every((t) => t === 'resolver')).toBe(true)
  })

  it('si la clave está mal, sigue siendo «mal» (decide la resolución a ciegas)', async () => {
    const r = await verificarExtraida(mc, { llamar: verificadorQueContestaLoCorrecto('A') })
    expect(r.estado).toBe('mal')
    expect(r.motivo).toMatch(/a ciegas/)
  })

  it('con explicación se comporta como siempre: pregunta las dos cosas', async () => {
    const llamadas: string[] = []
    const r = await verificarExtraida({ ...mc, explanation: '3 + 5 = 8, es la B.' }, { llamar: verificadorQueContestaLoCorrecto('B', llamadas) })
    expect(r.estado).toBe('ok')
    expect(llamadas.sort()).toEqual(['coherencia', 'resolver'])
  })

  it('si el verificador a ciegas no responde, queda «sin verificar» (no «ok»)', async () => {
    const r = await verificarExtraida(mc, { llamar: async ({ tarea }) => { if (tarea === 'resolver') throw new Error('caído'); return { objeto: {} } } })
    expect(r.estado).toBe('sin_verificar')
  })

  it('el motivo de omisión está disponible para quien quiera informarlo', () => {
    expect(MOTIVO_SIN_EXPLICACION).toMatch(/sin explicación/)
  })
})
