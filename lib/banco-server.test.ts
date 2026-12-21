import { beforeEach, describe, expect, it, vi } from 'vitest'

/** CR4 · leerBanco: las marcas de «reportada» son accesorias y los reportes abiertos son una lista explícita de estados. */
const m = vi.hoisted(() => ({ consultas: [] as string[], fallaReportes: false, capturar: vi.fn() }))

vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.capturar }))
vi.mock('@/lib/banco-guardadas-server', () => ({ leerGuardadas: async () => [] }))
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray) => {
    const texto = strings.join('?').replace(/\s+/g, ' ')
    m.consultas.push(texto)
    if (texto.includes('FROM feedback_reports')) {
      return m.fallaReportes ? Promise.reject(new Error('conexión caída')) : Promise.resolve([{ teacher_quiz_id: 1, question_index: 0, question_id: null, veces: 2, ultimo: '2026-12-05T10:00:00.000Z' }])
    }
    if (texto.includes('FROM teacher_programs')) return Promise.resolve([])
    return Promise.resolve([
      { quiz_id: 1, indice: 0, title: 'Q', teacher_program_id: null, subject_name: 'Mate', created_at: '2026-12-01T10:00:00.000Z', pregunta: { question: '¿Cuánto es 2+2?', options: ['3', '4', '5', '6'], correct_answer: '4', type: 'multiple_choice' }, valor: null },
    ])
  },
}))

import { leerBanco } from './banco-server'

beforeEach(() => {
  m.consultas.length = 0
  m.fallaReportes = false
  m.capturar.mockClear()
})

describe('leerBanco · reportadas (CR4)', () => {
  it('marca la pregunta con el reporte abierto', async () => {
    const r = await leerBanco('doc-1')
    expect(r.preguntas).toHaveLength(1)
    expect(r.preguntas[0].reportada?.veces).toBe(2)
  })
  it('M1 · si la lectura de reportes tira, el Banco sale igual, sin marcas, y el error se registra', async () => {
    m.fallaReportes = true
    const r = await leerBanco('doc-1')
    expect(r.preguntas).toHaveLength(1)
    expect(r.preguntas.some((p) => p.reportada)).toBe(false)
    expect(m.capturar).toHaveBeenCalledTimes(1)
  })
  it('M2 · «abierto» es nuevo, visto y su legado revisado, escrito en positivo (sin NOT IN)', async () => {
    await leerBanco('doc-1')
    const t = m.consultas.find((c) => c.includes('FROM feedback_reports')) ?? ''
    expect(t).toContain("f.status IN ('nuevo', 'visto', 'revisado')")
    expect(t).not.toContain('NOT IN')
  })
})
