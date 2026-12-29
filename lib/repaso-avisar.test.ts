import { DEJA_AFUERA_LOS_DIAGNOSTICOS, textoDeConsulta } from '@/tests/ayudas/texto-de-consulta'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS315 (P5) · Lo que la campanita cuenta del repaso: cuántas preguntas tocan hoy (hasta 8, sólo las que se pueden
 * armar) y si practicó en la última semana. Fija el resultado de `repasoParaAvisar` para poder aliviar la consulta
 * (antes traía hasta 3.000 filas completas, con opciones y payload, sólo para contar).
 * La base simulada responde igual a la consulta de antes y a la nueva: filas con `id`, y sólo las pedidas con `= ANY`.
 */
const m = vi.hoisted(() => ({
  textos: [] as string[],
  respuestas: [] as Record<string, unknown>[],
}))
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray, ...params: unknown[]) => {
    const texto = textoDeConsulta(strings, params)
    m.textos.push(texto)
    if (texto.includes('FROM quiz_answers')) {
      const ids = params.find((p): p is number[] => Array.isArray(p) && p.every((x) => typeof x === 'number'))
      return Promise.resolve(texto.includes('= ANY') && ids ? m.respuestas.filter((r) => ids.includes(r.id as number)) : m.respuestas)
    }
    return Promise.resolve([])
  },
}))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (f: unknown[]) => f }))

import { repasoParaAvisar } from './repaso-server'

const AHORA = new Date('2026-12-10T12:00:00Z')
const dia = (n: number) => new Date(AHORA.getTime() + n * 86_400_000).toISOString()
let siguiente = 1

/** Una pregunta de opción múltiple respondida hace `hace` días. `armable: false` la deja sin respuesta correcta (no se puede repasar). */
function respuesta(texto: string, correcta: boolean, hace: number, armable = true) {
  return {
    id: siguiente++,
    question_id: `q-${texto}`,
    question_text: texto,
    question_type: 'multiple_choice',
    options: ['uno', 'dos', 'tres'],
    correct_answer: armable ? 1 : null,
    answer_payload: null,
    is_correct: correcta,
    explanation: 'porque sí',
    topic_name: 'tema',
    el: dia(-hace),
    materia: 'Matemática',
    quiz_id: null,
  }
}

beforeEach(() => {
  m.textos.length = 0
  m.respuestas = []
  siguiente = 1
})

describe('repasoParaAvisar (LS315)', () => {
  it('sin nada guardado: cero y no practicó', async () => {
    expect(await repasoParaAvisar('a1', AHORA)).toEqual({ cuantas: 0, practicoEnLaSemana: false })
  })

  it('cuenta lo errado que ya toca, y no lo que todavía no', async () => {
    m.respuestas = [respuesta('¿Uno?', false, 5), respuesta('¿Dos?', false, 10), respuesta('¿Tres?', false, 0), respuesta('¿Cuatro?', true, 20)]
    expect(await repasoParaAvisar('a1', AHORA)).toEqual({ cuantas: 2, practicoEnLaSemana: true })
  })

  it('no cuenta la que no se puede armar (sin respuesta correcta)', async () => {
    m.respuestas = [respuesta('¿Uno?', false, 5), respuesta('¿Dos?', false, 5, false)]
    expect((await repasoParaAvisar('a1', AHORA)).cuantas).toBe(1)
  })

  it('cuenta hasta 8', async () => {
    m.respuestas = Array.from({ length: 12 }, (_, i) => respuesta(`¿Pregunta ${i}?`, false, 5 + i))
    expect((await repasoParaAvisar('a1', AHORA)).cuantas).toBe(8)
  })

  it('si lo último es de hace más de una semana, no practicó en la semana', async () => {
    m.respuestas = [respuesta('¿Uno?', false, 30)]
    expect(await repasoParaAvisar('a1', AHORA)).toEqual({ cuantas: 1, practicoEnLaSemana: false })
  })

  it('la consulta que recorre las 3.000 filas no trae opciones, respuesta, explicación ni payload', async () => {
    m.respuestas = [respuesta('¿Uno?', false, 5)]
    await repasoParaAvisar('a1', AHORA)
    // EQE5.2: filtrar las que no cuentan no es traer el payload.
    const primera = m.textos[0].replace("a.answer_payload -> 'noCuenta' IS NULL", 'que_cuenta')
    for (const columna of ['options', 'correct_answer', 'answer_payload', 'explanation']) expect(primera).not.toContain(columna)
    // Y filtra igual que la consulta del repaso: sin diagnósticos, en la ventana, sólo tareas vencidas.
    expect(primera).toMatch(DEJA_AFUERA_LOS_DIAGNOSTICOS)
    expect(primera).toContain('make_interval')
    expect(primera).toContain('asg.due_at < NOW()')
  })

  it('sin nada que toque hoy no hay segunda consulta; con algo, se piden sólo las elegidas', async () => {
    m.respuestas = [respuesta('¿Reciente?', false, 0)]
    await repasoParaAvisar('a1', AHORA)
    expect(m.textos.filter((t) => t.includes('FROM quiz_answers'))).toHaveLength(1)
    m.textos.length = 0
    m.respuestas = [respuesta('¿Toca?', false, 5), respuesta('¿Todavía no?', false, 0)]
    await repasoParaAvisar('a1', AHORA)
    const consultas = m.textos.filter((t) => t.includes('FROM quiz_answers'))
    expect(consultas).toHaveLength(2)
    expect(consultas[1]).toContain('a.id = ANY')
  })
})
