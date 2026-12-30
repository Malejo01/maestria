/** L69-7 · El lote lee solo las preguntas del tema que va a armar, y cuenta lo mismo que antes leyendo el programa entero. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { depsDelLoteDeLaRuta, olvidarLa080, previasDelTema, stockDelPrograma } from './programas-compartidos-banco-server'

const pregunta = (question: string) => ({ type: 'multiple_choice', question, options: ['La Paz', 'Lima', 'Quito', 'Bogotá'], correctAnswer: 0, explanation: 'Es La Paz.' })
// Una apta, una que ya no lo es (nombra un subrayado que no existe) y una de otro tema.
const FILAS = [
  { id: 1, tema_clave: 'a', tema_nombre: 'A', pregunta: pregunta('¿Cuál es la capital de Bolivia?') },
  { id: 2, tema_clave: 'a', tema_nombre: 'A', pregunta: pregunta('¿Cuál es la palabra subrayada?') },
  { id: 3, tema_clave: 'b', tema_nombre: 'B', pregunta: pregunta('¿Cuál es la capital de Perú?') },
]

const consultas = () => sqlMock.mock.calls.map((c) => (c[0] as TemplateStringsArray).join('?'))

beforeEach(() => {
  olvidarLa080()
  sqlMock.mockReset()
  sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const t = partes.join('?')
    if (t.includes('to_regclass')) return [{ preguntas: 'a', servidas: 'b', lotes: 'c' }]
    if (t.includes('jsonb_agg'))
      return ['a', 'b'].map((tema) => {
        const suyas = FILAS.filter((f) => f.tema_clave === tema)
        return { tema_clave: tema, tema_nombre: tema.toUpperCase(), unidad_clave: 'u', activas: suyas.length, preguntas: suyas.map((f) => f.pregunta) }
      })
    return FILAS.filter((f) => f.tema_clave === valores[1])
  })
})

const deps = () => depsDelLoteDeLaRuta({ modeloPara: () => ({ proveedor: 'google', id: 'x' }), generarTema: vi.fn() })

describe('stockDeTema del lote', () => {
  it.each(['a', 'b', 'sin-preguntas'])('da lo mismo que la forma vieja para el tema %s', async (tema) => {
    const antes = {
      activas: (await stockDelPrograma(7)).find((s) => s.temaClave === tema)?.activas ?? 0,
      previas: await previasDelTema(7, tema),
    }
    expect(await deps().stockDeTema(7, tema)).toEqual({ ...antes, salteadas: 0 })
  })

  it('una pregunta que no es un objeto se saltea y se cuenta, no rompe el lote', async () => {
    FILAS.push({ id: 4, tema_clave: 'a', tema_nombre: 'A', pregunta: null as never })
    try {
      const r = await deps().stockDeTema(7, 'a')
      expect(r.salteadas).toBe(1)
      expect(r.previas).toEqual(['¿Cuál es la capital de Bolivia?', '¿Cuál es la palabra subrayada?'])
      expect(r.activas).toBe(1)
      expect(await previasDelTema(7, 'a')).toEqual(r.previas)
    } finally {
      FILAS.pop()
    }
  })

  it('no lee el programa entero: una sola consulta, del tema', async () => {
    await deps().stockDeTema(7, 'a')
    const leidas = consultas().filter((t) => !t.includes('to_regclass'))
    expect(leidas).toHaveLength(1)
    expect(leidas[0]).not.toContain('jsonb_agg')
    expect(leidas[0]).toContain('tema_clave = ?')
  })
})
