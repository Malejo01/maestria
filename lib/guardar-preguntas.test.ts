import { afterEach, describe, expect, it, vi } from 'vitest'
import { guardarPreguntas } from './guardar-preguntas'
import type { TeacherQuiz } from './types'

/** EQC12.2 · La lista de tareas tiene que enterarse del nombre nuevo del original. */
const quiz = { id: 5, title: 'T', questions: [], questionCount: 0 } as unknown as TeacherQuiz

afterEach(() => vi.unstubAllGlobals())

describe('guardarPreguntas · copia', () => {
  it('devuelve cómo quedó llamado el original', async () => {
    vi.stubGlobal('fetch', vi.fn(async () =>
      new Response(JSON.stringify({ quiz: { id: 6, question_count: 0, questions: [] }, copiado: true, original: { id: 5, title: 'T (versión anterior)' } }), { status: 200 })))
    const r = await guardarPreguntas(quiz, [])
    expect(r.ok && r.original).toEqual({ id: 5, title: 'T (versión anterior)' })
  })
})
