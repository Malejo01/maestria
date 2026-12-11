import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => []) }))

import { resolveQuizRequest } from './quiz-generation'

const base = { subject: 'Matemática', topics: [{ id: 't', name: 'Fracciones' }], mode: 'practico', questionCount: 5 }

describe('LS289 · resolveQuizRequest acota lo que va al prompt', () => {
  it('un pedido normal pasa', () => {
    expect(resolveQuizRequest(base).ok).toBe(true)
  })
  it.each([
    ['materia larga', { subject: 'a'.repeat(301) }],
    ['contexto pedagógico enorme', { pedagogyContext: 'a'.repeat(20_001) }],
    ['demasiados temas', { topics: Array.from({ length: 201 }, (_, i) => ({ id: String(i), name: 'T' })) }],
    ['un tema con nombre larguísimo', { topics: [{ id: 't', name: 'a'.repeat(301) }] }],
    ['demasiadas preguntas previas', { previousQuestions: Array.from({ length: 301 }, () => ({ question: 'x' })) }],
    ['preguntas previas que pesan demasiado', { previousQuestions: [{ question: 'a'.repeat(300_001) }] }],
    ['unidades que pesan demasiado', { subjectUnits: [{ name: 'U', topics: [{ id: 't', name: 'a'.repeat(300_001) }] }] }],
    ['demasiados ids previos', { previousQuestionIds: Array.from({ length: 501 }, (_, i) => `q${i}`) }],
    ['carrera larga', { carrera: 'a'.repeat(301) }],
  ])('%s: 400 con un texto', (_nombre, extra) => {
    const r = resolveQuizRequest({ ...base, ...extra })
    expect(r.ok).toBe(false)
    expect(!r.ok && r.error.length).toBeGreaterThan(5)
  })
  it('lo grande pero razonable sigue pasando (un programa de 40 unidades con 20 temas)', () => {
    const subjectUnits = Array.from({ length: 40 }, (_, u) => ({ name: `Unidad ${u}`, topics: Array.from({ length: 20 }, (_, t) => ({ id: `${u}-${t}`, name: `Tema largo número ${t} de la unidad ${u}` })) }))
    expect(resolveQuizRequest({ ...base, subjectUnits, pedagogyContext: 'a'.repeat(5000) }).ok).toBe(true)
  })
})
