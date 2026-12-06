import { describe, expect, it } from 'vitest'
import { ACCIONES, ID_DE_ACCIONES } from '../../lib/como-hago'
import { GUIAS } from '../../lib/ayuda'
import { verificarSoloAnthropic } from './rehacer-muestra'
import {
  PREGUNTAS, TOPE_USD, acierta, armarInforme, costoDeLlamada, elegirSimulado, entornoDeAyuda, resumir, type FilaDeMedicion,
} from './medir-como-hago'

describe('medir-como-hago (AN5)', () => {
  it('son 30 preguntas, 10 por persona, y lo esperado existe en el índice', () => {
    expect(PREGUNTAS).toHaveLength(30)
    for (const p of ['Mónica', 'Laura', 'Martín']) expect(PREGUNTAS.filter((x) => x.persona === p)).toHaveLength(10)
    const validos = new Set<string>([...ID_DE_ACCIONES, ...GUIAS])
    for (const q of PREGUNTAS) {
      expect(q.esperado.length).toBeGreaterThan(0)
      for (const e of q.esperado) expect(validos.has(e), `${q.pregunta} → ${e}`).toBe(true)
    }
    expect(ACCIONES.length).toBeGreaterThan(5)
  })

  it('acierta: coincide con la acción o con el artículo; «no sé» no acierta', () => {
    expect(acierta({ accion: 'mandar-tarea', articulo: null }, ['mandar-tarea'])).toBe(true)
    expect(acierta({ accion: null, articulo: 'diagnostico' }, ['diagnostico'])).toBe(true)
    expect(acierta({ accion: 'crear-grupo', articulo: null }, ['mandar-tarea'])).toBe(false)
    expect(acierta({ accion: null, articulo: null }, ['mandar-tarea'])).toBe(false)
  })

  it('resume por persona', () => {
    const f = (persona: 'Mónica' | 'Laura', ok: boolean): FilaDeMedicion => ({ pregunta: { persona, pregunta: 'x', esperado: ['a'] }, resultado: null, ok })
    expect(resumir([f('Mónica', true), f('Mónica', false), f('Laura', true), f('Laura', true)])).toEqual({
      total: 4, aciertos: 3, porcentaje: 75, porPersona: { Mónica: { total: 2, aciertos: 1 }, Laura: { total: 2, aciertos: 2 } },
    })
  })

  it('el simulador acierta lo obvio y dice «no sé» de lo ajeno', () => {
    expect(elegirSimulado('exportar cuestionario a moodle', [{ slug: 'exportar-a-moodle', titulo: 'Exportar a Moodle', resumen: 'Llevá tus cuestionarios al aula virtual.' }]).articulo).toBe('exportar-a-moodle')
    expect(elegirSimulado('qué hora es en Tokio', [])).toEqual({ accion: null, articulo: null })
  })

  it('la guardia: variables de Haiku, esfuerzo bajo, sin respaldo; y se niega si no es Anthropic', () => {
    expect(entornoDeAyuda()).toEqual({ MAESTRIA_MODELO_AYUDA: 'anthropic/claude-haiku-5-5', MAESTRIA_ESFUERZO_AYUDA: 'bajo', MAESTRIA_MODELO_RESPALDO: 'ninguno' })
    expect(() => verificarSoloAnthropic([{ uso: 'ayuda', proveedor: 'google', id: 'gemini-3.1-flash-lite' }])).toThrow(/Anthropic/)
    expect(() => verificarSoloAnthropic([{ uso: 'ayuda', proveedor: 'anthropic', id: 'claude-haiku-5-5' }])).not.toThrow()
  })

  it('el costo usa el precio de Haiku 5.5 y 30 llamadas en el peor caso entran en el tope', () => {
    expect(costoDeLlamada({ entrada: 1_000_000, salida: 1_000_000 })).toBeCloseTo(0.6)
    expect(30 * costoDeLlamada({ entrada: 3500, salida: 500 })).toBeLessThan(TOPE_USD)
  })

  it('el informe trae el acierto, la tabla de 30 y el costo', () => {
    const filas: FilaDeMedicion[] = PREGUNTAS.map((p, i) => ({ pregunta: p, resultado: { accion: p.esperado[0], articulo: null }, ok: i % 2 === 0 }))
    const t = armarInforme(filas, { modo: 'real', gastoUsd: 0.0123, modelo: 'claude-haiku-5-5', cortes: [] })
    expect(t).toContain('Acierto: 15 de 30 (50 %)')
    expect(t).toContain('USD 0.0123')
    expect(t.split('\n').filter((l) => /^\| \d+ \|/.test(l))).toHaveLength(30)
  })
})
