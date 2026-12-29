import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ filas: [] as unknown[], consultas: [] as { texto: string; valores: unknown[] }[] }))
vi.mock('@/lib/db', () => ({
  sql: (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const q = { texto: partes.join('?').replace(/\s+/g, ' ').trim(), valores }
    m.consultas.push(q)
    return Object.assign(q.texto.startsWith('SELECT x.id') ? [...m.filas] : [], q)
  },
}))

import { loteDeRecalculo } from './recorregir-clave-server'
import type { Question } from '@/lib/types'

const pregunta = { id: 'q1', type: 'multiple_choice', question: '¿2 + 2?', options: ['3', '4'], correctAnswer: 1, explanation: '', topic: 't', topicName: 'T' } as unknown as Question
const fila = (id: number, intento: number, elegida: number, extra = {}) => ({
  id, intento_id: intento, question_id: 'q1', question_text: '¿2 + 2?', question_type: 'multiple_choice', options: ['3', '4'],
  selected_answer: elegida, correct_answer: 0, answer_payload: null, is_correct: elegida === 0, explanation: '', ...extra,
})
const nuevas = new Map([['q1', pregunta]])

beforeEach(() => {
  m.filas = []
  m.consultas = []
})

describe('loteDeRecalculo', () => {
  it('sin claves cambiadas no lee nada, y sin nada que cambiar no arma lote', async () => {
    expect(await loteDeRecalculo('doc', 5, new Map())).toBeNull()
    expect(m.consultas).toHaveLength(0)
    m.filas = [fila(1, 9, 1, { correct_answer: 1, is_correct: true })]
    m.filas.push(fila(2, 8, 0, { question_text: 'Otra versión' }))
    const lote = (await loteDeRecalculo('doc', 5, nuevas))!
    expect(lote.pasos).toEqual([])
    expect(lote.resumir([])).toMatchObject({ notas: 0, quedaron: 1 })
  })

  it('lee solo lo de la docente y la tarea, y arma bloqueo, cambio y cuenta, en ese orden', async () => {
    m.filas = [fila(1, 9, 1), fila(2, 8, 0)]
    const lote = (await loteDeRecalculo('doc', 5, nuevas))!
    expect(m.consultas[0].texto).toContain('c.teacher_id = ?')
    expect(m.consultas[0].valores).toEqual(['doc', 5, ['q1']])
    const [bloqueo, cambio, cuenta] = lote.pasos as unknown as { texto: string; valores: unknown[] }[]
    expect(bloqueo.texto).toContain('ORDER BY att.id FOR UPDATE')
    expect(bloqueo.valores).toEqual([[8, 9]])
    expect(cambio.valores.slice(0, 4)).toEqual([[1, 2], [false, true], [true, false], [1, 1]])
    // Lo que la docente revisó en el medio no se pisa.
    expect(cambio.texto).toContain('x.is_correct IS NOT DISTINCT FROM t.antes')
    expect(cambio.texto).toContain('IS NOT DISTINCT FROM t.marca')
    expect(cuenta.texto).toContain('UPDATE quiz_attempts')
    expect(cuenta.valores).toEqual([[8, 9], 0, 6, 'doc'])
  })

  it('cuenta las notas que cambiaron, no las respuestas', async () => {
    m.filas = [fila(1, 9, 1)]
    const lote = (await loteDeRecalculo('doc', 5, nuevas))!
    expect(lote.resumir([{ score: '10.00', antes: '7.50' }, { score: '5.00', antes: '7.50' }, { score: '3.33', antes: '3.33' }])).toEqual({ notas: 2, subieron: 1, bajaron: 1, porCorregir: 0, quedaron: 0 })
  })
})
