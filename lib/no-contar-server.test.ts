import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  fila: null as { questions: unknown; tipo: string | null; rendida?: boolean } | null,
  lote: [] as { texto: string; valores: unknown[] }[],
  recalculadas: [] as { score: number; antes: number }[],
  guardada: [{ id: 5 }] as unknown[],
}))

vi.mock('@/lib/db', () => {
  const sql = Object.assign(
    (partes: TemplateStringsArray, ...valores: unknown[]) => {
      const texto = partes.join('?').replace(/\s+/g, ' ').trim()
      return Object.assign(texto.startsWith('SELECT q.questions') && m.fila ? [{ rendida: true, ...m.fila }] : [], { texto, valores })
    },
    {
      transaction: vi.fn(async (qs: { texto: string; valores: unknown[] }[]) => {
        m.lote = qs
        return qs.map((q) => (q.texto.startsWith('WITH r AS') ? m.recalculadas : q.texto.startsWith('UPDATE teacher_quizzes') ? m.guardada : []))
      }),
    },
  )
  return { sql }
})

import { marcarNoContar } from './no-contar-server'

const preguntas = [{ id: 'q1' }, { id: 'q2' }]
const paso = (inicio: string) => m.lote.find((q) => q.texto.startsWith(inicio))!

beforeEach(() => {
  m.fila = { questions: preguntas, tipo: 'tarea' }
  m.lote = []
  m.recalculadas = [{ score: 8, antes: 5 }, { score: 5, antes: 5 }, { score: 4, antes: 6 }]
  m.guardada = [{ id: 5 }]
})

describe('marcarNoContar', () => {
  it('una pregunta menos para todos, la marca en las respuestas, el recálculo y la pregunta, en una sola transacción', async () => {
    const r = await marcarNoContar('doc', 5, 'q2', true)
    expect(r).toMatchObject({ ok: true, questions: [{ id: 'q1' }, { id: 'q2', noCuenta: true }], recalculo: { notas: 2, subieron: 1, bajaron: 1 } })
    expect(m.lote[0].texto).toContain('FOR UPDATE')
    expect(paso('UPDATE quiz_attempts att').valores[0]).toBe(-1)
    // La marca va en answer_payload: is_correct (y lo corregido a mano) no se toca.
    expect(paso('UPDATE quiz_answers').texto).not.toContain('is_correct')
    for (const inicio of ['UPDATE quiz_attempts att', 'UPDATE quiz_answers', 'UPDATE teacher_quizzes']) {
      expect(paso(inicio).texto).toContain('questions = ?::jsonb')
      expect(paso(inicio).valores).toContain('doc')
    }
    const cuenta = paso('WITH r AS').texto
    expect(cuenta).toContain("x.answer_payload -> 'noCuenta' IS NULL")
    expect(cuenta).toContain('a.teacher_quiz_id = ?::int')
  })

  it('volver a contarla suma una y saca la marca', async () => {
    m.fila = { questions: [{ id: 'q1' }, { id: 'q2', noCuenta: true }], tipo: 'tarea' }
    const r = await marcarNoContar('doc', 5, 'q2', false)
    expect(r).toMatchObject({ ok: true, questions: preguntas })
    expect(paso('UPDATE quiz_attempts att').valores[0]).toBe(1)
  })

  it('pedir dos veces lo mismo no descuenta dos veces', async () => {
    m.fila = { questions: [{ id: 'q1' }, { id: 'q2', noCuenta: true }], tipo: 'tarea' }
    await expect(marcarNoContar('doc', 5, 'q2', true)).resolves.toMatchObject({ ok: true, recalculo: { notas: 0 } })
    expect(m.lote).toEqual([])
  })

  it.each([
    ['ninguna-contaria', { questions: [{ id: 'q1' }, { id: 'q2', noCuenta: true }], tipo: 'tarea' }, 'q1'],
    ['diagnostico', { questions: preguntas, tipo: 'diagnostico' }, 'q1'],
    ['sin-pregunta', { questions: preguntas, tipo: 'tarea' }, 'q9'],
    ['no-encontrada', null, 'q1'],
  ])('%s: no se escribe nada', async (motivo, fila, id) => {
    m.fila = fila
    await expect(marcarNoContar('doc', 5, id, true)).resolves.toEqual({ ok: false, motivo })
    expect(m.lote).toEqual([])
  })

  it('sin entregas colgando (una pestaña vieja, después de una copia) no se marca nada', async () => {
    m.fila = { questions: preguntas, tipo: 'tarea', rendida: false }
    await expect(marcarNoContar('doc', 5, 'q2', true)).resolves.toEqual({ ok: false, motivo: 'cambio' })
    expect(m.lote).toEqual([])
  })

  it('si la tarea cambió en el medio, lo dice', async () => {
    m.guardada = []
    await expect(marcarNoContar('doc', 5, 'q2', true)).resolves.toEqual({ ok: false, motivo: 'cambio' })
  })
})
