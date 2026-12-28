import { beforeEach, describe, expect, it, vi } from 'vitest'

/** CO3 · El cuestionario del repaso: con el permiso en el SQL (grupo y cuestionario de la docente), sin materia o sin filas, `null`. */
const m = vi.hoisted(() => ({ filas: [] as Record<string, unknown>[], consultas: [] as { texto: string; valores: unknown[] }[] }))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const crudo = (v: unknown) => (v as { sql?: string } | null)?.sql
    const texto = partes.reduce((t, parte, i) => t + (crudo(valores[i - 1]) ?? '?') + parte)
    m.consultas.push({ texto, valores: valores.filter((v) => crudo(v) === undefined) })
    return m.filas
  }),
}))

import { nombreDelAlumno, preguntasErradasDelAlumno, repasoDeLaTarea } from './revision-del-alumno-server'

beforeEach(() => {
  m.filas = []
  m.consultas = []
})

describe('CO3 · repasoDeLaTarea', () => {
  it('la tarea de otra docente (sin filas) da null y el SQL pide a la docente en el grupo y en el cuestionario', async () => {
    expect(await repasoDeLaTarea('doc-1', 5)).toBeNull()
    const { texto, valores } = m.consultas[0]
    expect(texto).toContain('c.teacher_id =')
    expect(texto).toContain('q.user_id =')
    expect(valores).toEqual(['doc-1', 'doc-1', 5])
  })
  it('sin materia, null', async () => {
    m.filas = [{ quiz_id: 3, materia_id: null, preguntas: [] }]
    expect(await repasoDeLaTarea('doc-1', 5)).toBeNull()
  })
  it('con materia da el cuestionario', async () => {
    m.filas = [{ quiz_id: 3, materia_id: 8, preguntas: [{ question: 'a' }] }]
    expect(await repasoDeLaTarea('doc-1', 5)).toEqual({ quizId: 3, materiaId: 8, preguntas: [{ question: 'a' }] })
  })
})

describe('CO3 · preguntasErradasDelAlumno', () => {
  it('lee question_index y pone la clave con el cuestionario', async () => {
    m.filas = [{ id: 1, question_index: 2, question_text: 'Tres', question_type: 'multiple_choice', options: ['a', 'b'], selected_answer: 0, correct_answer: 1 }]
    const cuest = { quizId: 3, materiaId: 8, preguntas: [{ question: 'x' }, { question: 'y' }, { question: 'Tres' }] }
    const [p] = await preguntasErradasDelAlumno('doc-1', { alumnoId: 'u', asignacionId: 5 }, cuest)
    expect(m.consultas[0].texto).toContain('a.question_index')
    expect(p.clave).toBe('3:2')
  })
})

describe('C391 · el tope es de preguntas, no de respuestas', () => {
  it('una fila por pregunta (la del intento más nuevo) con su cuenta, y el LIMIT después', async () => {
    await preguntasErradasDelAlumno('doc-1', { alumnoId: 'u', asignacionId: 5 })
    const { texto, valores } = m.consultas[0]
    // C392 · Por consigna pareja y correcta; el índice es el lugar entre las respondidas y no parte el grupo.
    const grupo = "trim(regexp_replace(a.question_text, '\\s+', ' ', 'g')), COALESCE(a.options ->> a.correct_answer, a.answer_payload ->> 'acceptedAnswers', a.answer_payload ->> 'correctAnswer', '')"
    expect(texto).toContain(`COUNT(*) OVER (PARTITION BY ${grupo})`)
    expect(texto).toContain(`ROW_NUMBER() OVER (PARTITION BY ${grupo} ORDER BY a.quiz_attempt_id DESC, a.id ASC)`)
    expect(texto).toContain(`MIN(a.question_index) OVER (PARTITION BY ${grupo}) AS primer_indice`)
    expect(texto).toContain('ORDER BY primer_indice ASC')
    expect(texto.indexOf('orden = 1')).toBeGreaterThan(-1)
    expect(texto.indexOf('LIMIT')).toBeGreaterThan(texto.indexOf('orden = 1'))
    expect(texto).toContain('c.teacher_id =')
    expect(valores).toEqual(['doc-1', 5, 'u', 60])
  })
  it('pasa `veces` a la fila', async () => {
    m.filas = [{ id: 1, question_index: 0, question_text: 'q', question_type: 'multiple_choice', options: ['a', 'b'], selected_answer: 0, correct_answer: 1, veces: 60 }]
    const [p] = await preguntasErradasDelAlumno('doc-1', { alumnoId: 'u', asignacionId: 5 })
    expect(p.veces).toBe(60)
  })
})

describe('EQB36.1 · «lo que erró» no lee lo pendiente ni lo de desarrollo', () => {
  it('pide solo lo calificado como mal, sin cortas ni largas', async () => {
    await preguntasErradasDelAlumno('doc-1', { alumnoId: 'u', asignacionId: 5 })
    const { texto } = m.consultas[0]
    expect(texto).toContain('a.is_correct = false')
    expect(texto).toContain("NOT IN ('short_answer', 'essay')")
    expect(texto).toContain("a.answer_payload ->> 'tipo' IS NULL")
  })
})

describe('L15-a · nombreDelAlumno', () => {
  it('de otra docente (sin filas) da null, y el SQL pide a la docente en el grupo y al miembro activo', async () => {
    expect(await nombreDelAlumno('doc-1', 'ajeno')).toBeNull()
    const { texto, valores } = m.consultas[0]
    expect(texto).toContain('c.teacher_id =')
    expect(texto).toContain("m.status = 'active'")
    expect(valores).toEqual(['doc-1', 'ajeno'])
  })
  it('de la docente, su nombre', async () => {
    m.filas = [{ alumno: 'Ana' }]
    expect(await nombreDelAlumno('doc-1', 'u')).toBe('Ana')
  })
})
