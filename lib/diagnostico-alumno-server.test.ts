import { beforeEach, describe, expect, it, vi } from 'vitest'

/** AO2 · El resultado del diagnóstico para el propio alumno, sobre la base simulada. */
const m = vi.hoisted(() => ({
  consultas: [] as { texto: string; valores: unknown[] }[],
  responder: (_texto: string, _valores: unknown[]): unknown[] => [],
}))

vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?').replace(/\s+/g, ' ').trim()
    m.consultas.push({ texto, valores })
    return m.responder(texto, valores)
  }),
}))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: vi.fn(async (filas: unknown[]) => filas) }))

import { leerResultadoParaElAlumno } from './diagnostico-alumno-server'

const AHORA = new Date('2026-12-06T15:00:00Z')
const temas = [{ id: 't1', name: 'Fracciones' }, { id: 't2', name: 'Ecuaciones' }]
const preguntas = [
  { id: 'q1', topic: 'Fracciones' },
  { id: 'q2', topic: 'Ecuaciones' },
]

function base(dueAt: string | null, propia = true) {
  m.responder = (texto) => {
    if (texto.includes('JOIN classroom_members')) return propia ? [{ id: 5, classroom_id: 1, diagnostico_id: 9, solo_user_id: null, solo_invitacion_id: null }] : []
    if (texto.includes('FROM classroom_assignments a JOIN teacher_quizzes q')) {
      return [{ assignment_id: 5, due_at: dueAt, id: 50, questions: preguntas, selected_topics: temas }]
    }
    if (texto.includes('FROM quiz_attempts')) return [{ id: 70, assignment_id: 5 }]
    if (texto.includes('FROM quiz_answers')) {
      return [
        { quiz_attempt_id: 70, question_index: 0, question_id: 'q1', is_correct: true },
        { quiz_attempt_id: 70, question_index: 1, question_id: 'q2', is_correct: false },
      ]
    }
    return []
  }
}

beforeEach(() => {
  m.consultas = []
})

describe('AO2 · leerResultadoParaElAlumno', () => {
  it('cerrado: temas bien y a reforzar, y nada de nota', async () => {
    base('2026-12-06T10:00:00Z')
    const r = await leerResultadoParaElAlumno('alumno-1', 5, AHORA)
    expect(r).toEqual({
      estado: 'cerrado',
      bien: [{ temaId: 't1', nombre: 'Fracciones' }],
      aReforzar: [{ temaId: 't2', nombre: 'Ecuaciones' }],
      practicables: [{ id: 't2', name: 'Ecuaciones' }],
    })
  })

  it('abierto (sin fecha límite): no devuelve nada y ni siquiera lee intentos ni respuestas', async () => {
    base(null)
    const r = await leerResultadoParaElAlumno('alumno-1', 5, AHORA)
    expect(r).toEqual({ estado: 'abierto' })
    expect(m.consultas.some((c) => c.texto.includes('quiz_attempts') || c.texto.includes('quiz_answers'))).toBe(false)
  })

  it('abierto (la fecha límite todavía no llegó): igual', async () => {
    base('2026-12-07T10:00:00Z')
    expect(await leerResultadoParaElAlumno('alumno-1', 5, AHORA)).toEqual({ estado: 'abierto' })
  })

  it('una tarea que no es suya (o no es diagnóstico): no_es_tuyo y no lee nada más', async () => {
    base('2026-12-06T10:00:00Z', false)
    expect(await leerResultadoParaElAlumno('otro-alumno', 5, AHORA)).toEqual({ estado: 'no_es_tuyo' })
    expect(m.consultas).toHaveLength(1)
  })

  it('siempre filtra por el id del viewer: sus intentos y su pertenencia al grupo', async () => {
    base('2026-12-06T10:00:00Z')
    await leerResultadoParaElAlumno('alumno-1', 5, AHORA)
    const miembros = m.consultas.find((c) => c.texto.includes('JOIN classroom_members'))
    const intentos = m.consultas.find((c) => c.texto.includes('FROM quiz_attempts'))
    expect(miembros?.valores).toContain('alumno-1')
    expect(intentos?.valores).toContain('alumno-1')
    expect(intentos?.texto).toContain('user_id =')
  })
})
