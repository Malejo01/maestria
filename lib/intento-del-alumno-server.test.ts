import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQB33.1 · El repaso de un intento solo sale para su dueño (cuenta o invitado). */
const base = vi.hoisted(() => ({ tipo: 'tarea', usados: 1 }))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const q = partes.join('?')
    if (q.includes('FROM classroom_assignments a')) return [{ opens_at: null, due_at: null, max_attempts: 1, classroom_status: 'open', usados: base.usados }]
    if (q.includes('FROM quiz_answers')) return [{ id: 1, question_type: 'multiple_choice', correct_answer: 2, explanation: 'x', answer_payload: null }]
    // La única fila: el intento 7 es de «guest_ana».
    const [id, userId] = valores
    return String(id) === '7' && userId === 'guest_ana' ? [{ id: 7, assignment_id: 3, score: '6.67', es_diagnostico: base.tipo === 'diagnostico' }] : []
  }),
}))

import { intentoDelAlumno } from './intento-del-alumno-server'

beforeEach(() => {
  base.tipo = 'tarea'
  base.usados = 1
})

describe('intentoDelAlumno', () => {
  it('su dueño lo ve con sus respuestas', async () => {
    const r = await intentoDelAlumno('guest_ana', 7)
    expect(r?.attempt).toMatchObject({ id: 7, score: '6.67' })
    expect(r?.answers).toHaveLength(1)
  })
  it('otro invitado, cambiando el id, no ve nada', async () => {
    expect(await intentoDelAlumno('guest_beto', 7)).toBeNull()
  })
  it('con intentos por delante va sin la clave', async () => {
    base.usados = 0
    expect((await intentoDelAlumno('guest_ana', 7))?.answers[0]).toMatchObject({ correct_answer: null, explanation: '' })
  })
  it('un diagnóstico no devuelve respuestas ni nota', async () => {
    base.tipo = 'diagnostico'
    const r = await intentoDelAlumno('guest_ana', 7)
    expect(r?.answers).toEqual([])
    expect(r?.attempt).not.toHaveProperty('score')
  })
})
