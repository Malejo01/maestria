import { DEJA_AFUERA_LOS_DIAGNOSTICOS, textoDeConsulta } from '@/tests/ayudas/texto-de-consulta'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * AK · El repaso nunca trae las preguntas de un diagnóstico (llevarían el acierto y la respuesta correcta).
 * LS294b · Ni las de un cuestionario que sigue rendible en otra tarea de otro grupo del alumno.
 */
const m = vi.hoisted(() => ({
  textos: [] as string[],
  respuestas: [] as Record<string, unknown>[],
  tareas: [] as Record<string, unknown>[],
  falla: false,
}))
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = textoDeConsulta(strings, valores)
    m.textos.push(texto)
    if (texto.includes('FROM quiz_answers')) return Promise.resolve(m.respuestas)
    if (texto.includes('FROM classroom_assignments a')) return m.falla ? Promise.reject(new Error('caída')) : Promise.resolve(m.tareas)
    return Promise.resolve([])
  },
}))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (f: unknown[]) => f }))

import { cuantasParaRepasar, paraRepasarHoy, repasoPorMateriaParaAvisar } from './repaso-server'

const AHORA = new Date('2026-12-10T12:00:00Z')
const dia = (n: number) => new Date(AHORA.getTime() + n * 86_400_000).toISOString()

/** Una pregunta errada hace 10 días, de la tarea de un cuestionario (la de un grupo A, ya vencida). */
function respuesta(quizId: number | null, texto: string) {
  return {
    question_id: `q-${texto}`,
    question_text: texto,
    question_type: 'multiple_choice',
    options: ['uno', 'dos', 'tres'],
    correct_answer: 1,
    answer_payload: null,
    is_correct: false,
    explanation: 'porque sí',
    topic_name: 'tema',
    el: dia(-10),
    materia: 'Matemática',
    quiz_id: quizId,
  }
}

function tarea(extra: Record<string, unknown>) {
  return {
    id: 2,
    teacher_quiz_id: 7,
    opens_at: null,
    due_at: dia(5),
    max_attempts: null,
    classroom_status: 'open',
    solo_user_id: null,
    solo_invitacion_id: null,
    intentos_usados: 0,
    ...extra,
  }
}

describe('repaso-server', () => {
  beforeEach(() => {
    m.textos.length = 0
    m.respuestas = []
    m.tareas = []
    m.falla = false
  })

  it('la consulta deja afuera los diagnósticos', async () => {
    await paraRepasarHoy('alumno-1')
    expect(m.textos[0]).toMatch(DEJA_AFUERA_LOS_DIAGNOSTICOS)
  })

  it('un cuestionario vencido en el grupo A y abierto en el B no se repasa (no muestra la clave)', async () => {
    m.respuestas = [respuesta(7, 'Pregunta del cuestionario 7')]
    m.tareas = [tarea({ id: 1, due_at: dia(-3) }), tarea({ id: 2, due_at: dia(5) })]
    expect(await paraRepasarHoy('alumno-1', undefined, AHORA)).toEqual([])
  })

  it('si en el grupo B ya venció, o no le quedan intentos, o el aula cerró, se repasa', async () => {
    m.respuestas = [respuesta(7, 'Pregunta del cuestionario 7')]
    for (const otra of [{ due_at: dia(-1) }, { max_attempts: 1, intentos_usados: 1 }, { classroom_status: 'closed' }, { opens_at: dia(2) }]) {
      m.tareas = [tarea({ id: 1, due_at: dia(-3) }), tarea({ id: 2, ...otra })]
      const q = await paraRepasarHoy('alumno-1', undefined, AHORA)
      expect(q.map((p) => p.question), JSON.stringify(otra)).toEqual(['Pregunta del cuestionario 7'])
    }
  })

  it('si la tarea abierta del grupo B es de otro alumno, se repasa', async () => {
    m.respuestas = [respuesta(7, 'Pregunta del cuestionario 7')]
    m.tareas = [tarea({ id: 2, solo_user_id: 'otro-alumno' })]
    expect((await paraRepasarHoy('alumno-1', undefined, AHORA)).length).toBe(1)
  })

  it('un cuestionario distinto abierto en B no tapa al vencido', async () => {
    m.respuestas = [respuesta(7, 'Pregunta del cuestionario 7')]
    m.tareas = [tarea({ id: 2, teacher_quiz_id: 8 })]
    expect((await paraRepasarHoy('alumno-1', undefined, AHORA)).length).toBe(1)
  })

  it('lo de práctica libre (sin tarea) se repasa sin mirar tareas', async () => {
    m.respuestas = [respuesta(null, 'Práctica libre')]
    expect((await paraRepasarHoy('alumno-1', undefined, AHORA)).length).toBe(1)
    expect(m.textos.some((t) => t.includes('FROM classroom_assignments a'))).toBe(false)
  })

  it('si no se puede averiguar qué sigue abierto, lo que viene de una tarea queda afuera', async () => {
    m.respuestas = [respuesta(7, 'Pregunta del cuestionario 7'), respuesta(null, 'Práctica libre')]
    m.falla = true
    expect((await paraRepasarHoy('alumno-1', undefined, AHORA)).map((p) => p.question)).toEqual(['Práctica libre'])
  })

  it('CW4: para tres materias lee las filas una sola vez y cada número es el de paraRepasarHoy sin fecha', async () => {
    m.respuestas = [
      { ...respuesta(null, 'Uno'), materia: 'Álgebra' },
      { ...respuesta(null, 'Dos'), materia: 'Álgebra' },
      { ...respuesta(null, 'Tres'), materia: 'Geometría' },
    ]
    m.textos.length = 0
    const cuantas = await cuantasParaRepasar('alumno-1', ['Álgebra', 'Geometría', 'Física'], AHORA)
    expect(m.textos.filter((t) => t.includes('FROM quiz_answers')).length).toBe(1)
    for (const materia of ['Álgebra', 'Geometría', 'Física']) {
      expect(cuantas.get(materia), materia).toBe((await paraRepasarHoy('alumno-1', materia, AHORA)).length)
    }
    expect([...cuantas.values()]).toEqual([2, 1, 0])
  })

  it('CW4: sin materias no consulta', async () => {
    m.textos.length = 0
    expect((await cuantasParaRepasar('alumno-1', [], AHORA)).size).toBe(0)
    expect(m.textos).toEqual([])
  })
})

describe('EQD2.5 · el repaso por materia para la campanita', () => {
  beforeEach(() => {
    m.textos.length = 0
    m.tareas = []
    m.falla = false
    m.respuestas = [1, 2].map((n) => ({ ...respuesta(null, `Pregunta ${n}`), id: n }))
  })

  it('da los mismos números que la portada con una lectura liviana, no la de las filas completas', async () => {
    const r = await repasoPorMateriaParaAvisar('alumno-1', ['Matemática', 'Historia'], AHORA)
    const lecturas = m.textos.filter((t) => t.includes('JOIN quiz_attempts'))
    expect(lecturas).toHaveLength(1)
    expect(lecturas[0]).not.toContain('a.options')
    expect(r.cuantas).toEqual(await cuantasParaRepasar('alumno-1', ['Matemática', 'Historia'], AHORA))
    expect(r.practicoEnLaSemana).toBe(false)
  })

  it('sin materias no consulta', async () => {
    await repasoPorMateriaParaAvisar('alumno-1', [], AHORA)
    expect(m.textos).toEqual([])
  })
})
