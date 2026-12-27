import { sinFragmentos, textoDeConsulta } from '@/tests/ayudas/texto-de-consulta'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQB33.1 · El repaso de un intento solo sale para su dueño (cuenta o invitado). */
const base = vi.hoisted(() => ({ tipo: 'tarea', usados: 1, consultas: [] as string[] }))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const q = textoDeConsulta(partes, valores)
    base.consultas.push(q)
    if (q.includes('FROM classroom_assignments a')) return [{ opens_at: null, due_at: null, max_attempts: 1, classroom_status: 'open', usados: base.usados }]
    if (q.includes('FROM quiz_answers')) return [{ id: 1, question_type: 'multiple_choice', correct_answer: 2, explanation: 'x', answer_payload: null }]
    // La única fila: el intento 7 es de «guest_ana».
    const [id, userId] = sinFragmentos(valores)
    return String(id) === '7' && userId === 'guest_ana' ? [{ id: 7, assignment_id: 3, score: '6.67', title: 'Tarea 2', tarea_quitada: false, es_diagnostico: base.tipo === 'diagnostico' }] : []
  }),
}))

import { intentoDelAlumno } from './intento-del-alumno-server'

beforeEach(() => {
  base.tipo = 'tarea'
  base.usados = 1
  base.consultas = []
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

describe('EQC1.9 · de qué tarea es el intento', () => {
  it('pide el título de la tarea y marca el de una tarea que ya no está', async () => {
    await intentoDelAlumno('guest_ana', 7)
    const q = base.consultas[0].replace(/\s+/g, ' ')
    expect(q).toContain('tq.title,')
    expect(q).toContain('(att.assignment_id IS NULL AND att.attempt_number IS NOT NULL) AS tarea_quitada')
  })
  it.each(['tarea', 'diagnostico'])('el título llega con el intento (%s)', async (tipo) => {
    base.tipo = tipo
    expect((await intentoDelAlumno('guest_ana', 7))?.attempt).toMatchObject({ title: 'Tarea 2', tarea_quitada: false })
  })
})
