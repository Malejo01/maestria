import { beforeEach, describe, expect, it, vi } from 'vitest'

/** BO3 · La base simulada guarda las respuestas y el intento; las consultas se contestan por su texto. */
const base = vi.hoisted(() => ({
  dueña: 'docente-dueña',
  respuestas: [] as { id: number; intento: number; is_correct: boolean | null; payload: Record<string, unknown>; creada: string }[],
  intento: { id: 7, total_questions: 4, correct_answers: 0, incorrect_answers: 0, ungraded_answers: 0, score: 0, passed: false },
  consultas: [] as { texto: string; valores: unknown[] }[],
  transacciones: [] as number[],
}))

vi.mock('@/lib/db', () => {
  const sql = async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?').replace(/\s+/g, ' ').trim()
    base.consultas.push({ texto, valores })
    const esDeLaDueña = valores.includes(base.dueña)
    if (texto.startsWith('SELECT a.id AS respuesta_id')) {
      if (!esDeLaDueña) return []
      const id = (valores[1] as number | null) ?? null
      return base.respuestas
        .filter((r) => (id === null || r.id === id) && (r.is_correct !== true || 'correccionIa' in r.payload || 'corregidaPorDocente' in r.payload))
        .map((r) => ({ respuesta_id: r.id, question_text: 'Consigna', answer_payload: r.payload, is_correct: r.is_correct, created_at: r.creada, intento_id: r.intento, user_id: 'a1', alumno: 'Ana', grupo: '3° A', title: 'Tarea 1' }))
    }
    if (texto.startsWith('SELECT a.answer_payload')) {
      if (!esDeLaDueña) return []
      const r = base.respuestas.find((x) => x.id === valores[1])
      return r ? [{ answer_payload: r.payload, is_correct: r.is_correct }] : []
    }
    if (texto.startsWith('UPDATE quiz_answers')) {
      const r = base.respuestas.find((x) => x.id === valores[2])!
      r.is_correct = valores[0] as boolean
      r.payload = JSON.parse(valores[1] as string)
      return []
    }
    if (texto.startsWith('SELECT att.total_questions')) {
      const filas = base.respuestas.filter((r) => r.intento === base.intento.id)
      return [{ total_questions: base.intento.total_questions, bien: filas.filter((r) => r.is_correct === true).length, sin: filas.filter((r) => r.is_correct === null).length, filas: filas.length }]
    }
    if (texto.startsWith('UPDATE quiz_attempts')) {
      const [c, i, u, score, passed] = valores as [number, number, number, number, boolean]
      Object.assign(base.intento, { correct_answers: c, incorrect_answers: i, ungraded_answers: u, score, passed })
      return []
    }
    return []
  }
  return { sql: Object.assign(sql, { transaction: vi.fn(async (consultas: Promise<unknown>[]) => { base.transacciones.push(consultas.length); return Promise.all(consultas) }) }) }
})

import { contarCortasParaRevisar, cortaDeLaDocente, cortasParaRevisar, revisarCorta } from './cortas-revisadas-server'

const AHORA = new Date('2026-12-10T22:00:00Z')

beforeEach(() => {
  base.consultas = []
  base.transacciones = []
  base.intento = { id: 7, total_questions: 4, correct_answers: 0, incorrect_answers: 0, ungraded_answers: 0, score: 0, passed: false }
  base.respuestas = [
    { id: 1, intento: 7, is_correct: true, payload: { selectedText: 'x=2' }, creada: '2026-12-10T10:00:00Z' }, // resuelta sola: no va
    { id: 2, intento: 7, is_correct: false, payload: { selectedText: 'x=3', acceptedAnswers: ['2'], correccionIa: { isCorrect: false, feedback: 'No coincide.' } }, creada: '2026-12-10T10:01:00Z' },
    { id: 3, intento: 7, is_correct: null, payload: { selectedText: '??', gradingStatus: 'ungraded' }, creada: '2026-12-10T10:02:00Z' },
    { id: 4, intento: 7, is_correct: true, payload: { selectedText: 'ok', correccionIa: { isCorrect: true, feedback: null }, corregidaPorDocente: { valoracion: 'bien', nota: null, el: 'x' } }, creada: '2026-12-10T10:03:00Z' },
  ]
})

describe('BO3 · la lista', () => {
  it('sin las que resolvió la corrección local; primero las que esperan y al final las ya revisadas', async () => {
    const lista = await cortasParaRevisar(base.dueña)
    expect(lista.map((c) => [c.respuestaId, c.estado])).toEqual([[2, 'ia'], [3, 'sin-calificar'], [4, 'revisada']])
  })

  it('trae la respuesta, lo aceptado y el motivo de la IA', async () => {
    const c = (await cortasParaRevisar(base.dueña)).find((x) => x.respuestaId === 2)!
    expect(c).toMatchObject({ respuesta: 'x=3', aceptadas: ['2'], alumno: 'Ana', grupo: '3° A', correcta: false, ia: { isCorrect: false, feedback: 'No coincide.' } })
  })

  it('otra docente no ve nada, y la consulta se hace con su id', async () => {
    expect(await cortasParaRevisar('otra-docente')).toEqual([])
    expect(base.consultas[0].valores).toContain('otra-docente')
    expect(await cortaDeLaDocente('otra-docente', 2)).toBeNull()
  })
})

describe('BO3 · revisar recalcula el intento', () => {
  it('Bien sobre una mal de la IA: pasa a correcta, queda la marca y sube la nota', async () => {
    const corta = (await cortaDeLaDocente(base.dueña, 2))!
    const r = await revisarCorta(base.dueña, corta, 'bien', 'Era válida.', AHORA)
    expect(r.correcta).toBe(true)
    const guardada = base.respuestas.find((x) => x.id === 2)!
    expect(guardada.is_correct).toBe(true)
    expect(guardada.payload).toMatchObject({ selectedText: 'x=3', correccionIa: { isCorrect: false }, corregidaPorDocente: { valoracion: 'bien', nota: 'Era válida.' } })
    // 4 preguntas: respuestas 1, 2 y 4 bien; la 3 sin calificar → 3 / (4-1) = 10
    expect(base.intento).toMatchObject({ correct_answers: 3, incorrect_answers: 0, ungraded_answers: 1, score: 10, passed: true })
  })

  it('Parcial cuenta como acierto y Mal como error', async () => {
    await revisarCorta(base.dueña, (await cortaDeLaDocente(base.dueña, 3))!, 'parcial', null, AHORA)
    expect(base.respuestas.find((x) => x.id === 3)!.is_correct).toBe(true)
    expect(base.respuestas.find((x) => x.id === 3)!.payload).not.toHaveProperty('gradingStatus')
    await revisarCorta(base.dueña, (await cortaDeLaDocente(base.dueña, 4))!, 'mal', null, AHORA)
    expect(base.respuestas.find((x) => x.id === 4)!.is_correct).toBe(false)
    // 1 y 3 bien (2 sigue mal, 4 ahora mal): 2 / 4 = 5
    expect(base.intento).toMatchObject({ correct_answers: 2, incorrect_answers: 2, ungraded_answers: 0, score: 5, passed: false })
  })

  it('la respuesta y el intento se escriben juntos, en una sola transacción', async () => {
    await revisarCorta(base.dueña, (await cortaDeLaDocente(base.dueña, 2))!, 'bien', null, AHORA)
    expect(base.transacciones).toEqual([2])
  })

  it('es idempotente: repetir la misma revisión deja el mismo intento y no acumula', async () => {
    const corta = (await cortaDeLaDocente(base.dueña, 2))!
    await revisarCorta(base.dueña, corta, 'bien', null, AHORA)
    const una = JSON.stringify([base.intento, base.respuestas])
    await revisarCorta(base.dueña, (await cortaDeLaDocente(base.dueña, 2))!, 'bien', null, AHORA)
    expect(JSON.stringify([base.intento, base.respuestas])).toBe(una)
  })

  it('cambiarla otra vez recalcula desde las respuestas guardadas', async () => {
    await revisarCorta(base.dueña, (await cortaDeLaDocente(base.dueña, 2))!, 'bien', null, AHORA)
    await revisarCorta(base.dueña, (await cortaDeLaDocente(base.dueña, 2))!, 'mal', 'Me equivoqué.', AHORA)
    expect(base.respuestas.find((x) => x.id === 2)!.payload).toMatchObject({ corregidaPorDocente: { valoracion: 'mal', nota: 'Me equivoqué.' } })
    expect(base.intento).toMatchObject({ correct_answers: 2, incorrect_answers: 1, ungraded_answers: 1 })
  })

  it('las preguntas sin responder cuentan como error en la nota', async () => {
    base.intento.total_questions = 6
    await revisarCorta(base.dueña, (await cortaDeLaDocente(base.dueña, 2))!, 'bien', null, AHORA)
    // 3 bien, 1 sin calificar, 2 sin responder: 3 / (6-1) = 6
    expect(base.intento).toMatchObject({ correct_answers: 3, incorrect_answers: 2, ungraded_answers: 1, score: 6, passed: true })
  })

  it('no escribe nada si la respuesta no es de la docente', async () => {
    const corta = (await cortaDeLaDocente(base.dueña, 2))!
    base.consultas = []
    await expect(revisarCorta('otra-docente', corta, 'bien', null, AHORA)).rejects.toThrow()
    expect(base.respuestas.find((x) => x.id === 2)!.payload).not.toHaveProperty('corregidaPorDocente')
  })
})

describe('BO3 · las consultas dicen de quién es lo que leen y escriben', () => {
  const deLaDocente = (texto: string) => {
    expect(texto, 'filtra por la docente').toContain('c.teacher_id =')
    // Solo tareas: la práctica extra de un grupo (sin tarea) la escribe el cliente y no se le cree.
    expect(texto, 'solo de tareas').toContain('JOIN classroom_assignments asg ON asg.id = att.assignment_id')
    // Un ensayo o un tipo de Moodle guardado como corta no entra acá.
    expect(texto, 'sin ensayos ni tipos de Moodle').toContain("a.answer_payload ->> 'tipo' IS NULL")
  }

  it('la lista, solo de tareas de la docente y sin ensayos', async () => {
    await cortasParaRevisar(base.dueña)
    deLaDocente(base.consultas[0].texto)
  })

  it('el contador de «Hoy» usa los mismos filtros que la lista (no se infla con la práctica extra)', async () => {
    await contarCortasParaRevisar(base.dueña)
    deLaDocente(base.consultas[0].texto)
  })

  it('revisar: la lectura previa y las dos escrituras llevan a la docente', async () => {
    await revisarCorta(base.dueña, (await cortaDeLaDocente(base.dueña, 2))!, 'bien', null, AHORA)
    const previa = base.consultas.find((q) => q.texto.startsWith('SELECT a.answer_payload'))!
    expect(previa.texto).toContain('c.teacher_id =')
    expect(previa.texto).toContain('JOIN classroom_assignments asg')
    for (const q of base.consultas.filter((x) => /^UPDATE/.test(x.texto))) {
      expect(q.texto, q.texto.slice(0, 40)).toContain('c.teacher_id =')
      expect(q.valores, 'lleva el id de la docente').toContain(base.dueña)
    }
    expect(base.consultas.filter((x) => /^UPDATE/.test(x.texto))).toHaveLength(2)
  })
})
