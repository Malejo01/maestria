import { DEJA_AFUERA_LOS_DIAGNOSTICOS, textoDeConsulta } from '@/tests/ayudas/texto-de-consulta'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * AK · El alumno no recibe cómo le fue en un diagnóstico por la API: ni en el
 * historial (puntaje, aprobado, correctas) ni en el detalle del intento.
 */
const m = vi.hoisted(() => ({ ejecutadas: [] as string[], intento: {} as Record<string, unknown> }))

vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = textoDeConsulta(strings, valores).replace(/\s+/g, ' ').trim()
    m.ejecutadas.push(texto)
    let filas: unknown[] = []
    if (texto.includes('FROM users')) filas = [{ id: 'alumno-1' }]
    else if (texto.includes('FROM quiz_attempts att') && texto.includes('LIMIT 21')) filas = [m.intento]
    else if (texto.includes('FROM quiz_attempts att') && texto.includes('att.id =')) filas = [m.intento]
    else if (texto.includes('FROM quiz_answers')) filas = [{ id: 1, is_correct: true, correct_answer: 2 }]
    return Promise.resolve(filas)
  },
}))
vi.mock('@/auth', () => ({ auth: vi.fn().mockResolvedValue({ user: { id: 'alumno-1' } }) }))
vi.mock('@/lib/a-reforzar-alumno-server', () => ({ temasAReforzar: vi.fn().mockResolvedValue([]) }))

import { GET as historial } from './history/route'
import { GET as detalle } from './attempt/[id]/route'

const BASE = { id: 9, subject: 'Física', mode: 'practico', topics: [], total_questions: 5, correct_answers: 4, incorrect_answers: 1, score: '8.00', passed: true, completed_at: '2026-11-20T10:00:00Z' }

beforeEach(() => {
  m.ejecutadas = []
})

describe('historial del alumno', () => {
  it('un intento de diagnóstico sale sin puntaje, aprobado ni correctas', async () => {
    m.intento = { ...BASE, es_diagnostico: true }
    const { attempts } = await (await historial(new Request('http://x/api/quiz/history'))).json()
    expect(attempts).toHaveLength(1)
    expect(attempts[0]).toMatchObject({ id: 9, subject: 'Física', diagnostico: true })
    for (const campo of ['score', 'passed', 'correct_answers', 'incorrect_answers']) expect(campo in attempts[0]).toBe(false)
  })

  it('un intento común conserva todo', async () => {
    m.intento = { ...BASE, es_diagnostico: false }
    const { attempts } = await (await historial(new Request('http://x/api/quiz/history'))).json()
    expect(attempts[0]).toMatchObject({ score: '8.00', passed: true, correct_answers: 4 })
    expect(attempts[0].diagnostico).toBeUndefined()
  })

  it('los totales de las tarjetas dejan afuera los diagnósticos', async () => {
    m.intento = { ...BASE, es_diagnostico: false }
    await historial(new Request('http://x/api/quiz/history'))
    const totales = m.ejecutadas.find((t) => t.includes('GROUP BY att.subject'))
    expect(totales).toMatch(DEJA_AFUERA_LOS_DIAGNOSTICOS)
  })
})

describe('BJ7 · historial: «Me preparo solo» sin nota, una tarea con el mismo nombre la conserva', () => {
  const GUARDA = 'att.assignment_id IS NULL AND att.classroom_id IS NULL AND pp.user_id = att.user_id AND pp.personal = TRUE AND pp.subject_name = att.subject'

  it('un intento de una materia personal sale sin puntaje ni aprobado, con la cuenta de aciertos', async () => {
    m.intento = { ...BASE, es_diagnostico: false, es_autodidacta: true }
    const { attempts } = await (await historial(new Request('http://x/api/quiz/history'))).json()
    expect(attempts[0]).toMatchObject({ autodidacta: true, correct_answers: 4 })
    for (const campo of ['score', 'passed']) expect(campo in attempts[0]).toBe(false)
  })

  it('una tarea (aunque se llame igual que una materia personal) conserva su nota', async () => {
    // El servidor ya dijo es_autodidacta = false para ella: la consulta lo exige sin tarea ni grupo.
    m.intento = { ...BASE, es_diagnostico: false, es_autodidacta: false }
    const { attempts } = await (await historial(new Request('http://x/api/quiz/history'))).json()
    expect(attempts[0]).toMatchObject({ score: '8.00', passed: true })
    expect(attempts[0].autodidacta).toBeUndefined()
  })

  it('con la 068 manda la columna materia_personal_id; el nombre es sólo el respaldo y exige no ser de tarea ni de grupo', async () => {
    m.intento = { ...BASE, es_diagnostico: false, es_autodidacta: false }
    await historial(new Request('http://x/api/quiz/history'))
    const lista = m.ejecutadas.find((t) => t.includes('LIMIT 21'))
    const totales = m.ejecutadas.find((t) => t.includes('GROUP BY att.subject'))
    const dominio = m.ejecutadas.find((t) => t.includes('json_agg'))
    const marca = `CASE WHEN jsonb_exists(to_jsonb(att), 'materia_personal_id') THEN to_jsonb(att) ->> 'materia_personal_id' IS NOT NULL ELSE EXISTS (SELECT 1 FROM teacher_programs pp WHERE ${GUARDA}) END`
    expect(lista).toContain(`(${marca}) AS es_autodidacta`)
    expect(totales).toContain(`AND NOT (${marca})`)
    expect(dominio).toContain(`AND NOT (${marca})`)
  })

  it('la práctica libre con el mismo nombre (materia_personal_id NULL con la columna) conserva su nota', async () => {
    // Con la 068 la fila viene es_autodidacta = false aunque el nombre coincida: la columna manda sobre el nombre.
    m.intento = { ...BASE, es_diagnostico: false, es_autodidacta: false }
    const { attempts } = await (await historial(new Request('http://x/api/quiz/history'))).json()
    expect(attempts[0]).toMatchObject({ score: '8.00', passed: true })
  })
})

describe('detalle de un intento', () => {
  const pedir = () => detalle(new Request('http://x'), { params: Promise.resolve({ id: '9' }) })

  it('de un diagnóstico: sin resultado y sin las respuestas corregidas', async () => {
    m.intento = { ...BASE, es_diagnostico: true }
    const cuerpo = await (await pedir()).json()
    expect(cuerpo.answers).toEqual([])
    expect(cuerpo.attempt.diagnostico).toBe(true)
    for (const campo of ['score', 'passed', 'correct_answers']) expect(campo in cuerpo.attempt).toBe(false)
    expect(m.ejecutadas.some((t) => t.includes('FROM quiz_answers'))).toBe(false)
  })

  it('de una tarea: igual que siempre', async () => {
    m.intento = { ...BASE, es_diagnostico: false }
    const cuerpo = await (await pedir()).json()
    expect(cuerpo.attempt.score).toBe('8.00')
    expect(cuerpo.answers).toHaveLength(1)
  })
})
