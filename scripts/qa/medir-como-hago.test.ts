import { describe, expect, it } from 'vitest'
import { ACCIONES, ID_DE_ACCIONES } from '../../lib/como-hago'
import { GUIAS } from '../../lib/ayuda'
import { verificarSoloAnthropic } from './rehacer-muestra'
import {
  PREGUNTAS, TOPE_USD, acierta, armarInforme, costoDeLlamada, elegirSimulado, entornoDeAyuda, resumir, type FilaDeMedicion,
} from './medir-como-hago'

describe('medir-como-hago (AN5)', () => {
  it('son 40 preguntas (las 30 de AN5 y 10 de AT1), con las tres personas, y lo esperado existe en el índice', () => {
    expect(PREGUNTAS).toHaveLength(40)
    for (const p of ['Mónica', 'Laura', 'Martín']) expect(PREGUNTAS.filter((x) => x.persona === p).length).toBeGreaterThanOrEqual(10)
    expect(new Set(PREGUNTAS.map((x) => x.pregunta)).size).toBe(40)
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

  it('el costo usa el precio de Haiku 5.5 y 40 llamadas en el peor caso entran en el tope', () => {
    expect(costoDeLlamada({ entrada: 1_000_000, salida: 1_000_000 })).toBeCloseTo(0.6)
    expect(40 * costoDeLlamada({ entrada: 5000, salida: 500 })).toBeLessThan(TOPE_USD)
  })

  it('el informe trae el acierto, la tabla de 40 y el costo', () => {
    const filas: FilaDeMedicion[] = PREGUNTAS.map((p, i) => ({ pregunta: p, resultado: { accion: p.esperado[0], articulo: null }, ok: i % 2 === 0 }))
    const t = armarInforme(filas, { modo: 'real', gastoUsd: 0.0123, modelo: 'claude-haiku-5-5', cortes: [] })
    expect(t).toContain('Acierto: 20 de 40 (50 %)')
    expect(t).toContain('USD 0.0123')
    expect(t.split('\n').filter((l) => /^\| \d+ \|/.test(l))).toHaveLength(40)
  })

  it('las 10 de AT1 cubren lo que sumaron AO, AP y AS', () => {
    const nuevas = PREGUNTAS.slice(30)
    expect(nuevas).toHaveLength(10)
    const cubiertas = new Set(nuevas.flatMap((q) => q.esperado))
    for (const id of ['imprimir-tarea', 'calendario-examenes', 'mandar-a-un-alumno', 'ver-pistas', 'importar-alumnos', 'en-vivo', 'banco-de-preguntas']) {
      expect(cubiertas.has(id), id).toBe(true)
    }
  })
})
