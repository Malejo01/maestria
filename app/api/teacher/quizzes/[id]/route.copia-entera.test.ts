import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQD2.6 · La copia toma lo del diagnóstico y recibe las asignaciones en una sola transacción: o pasa todo, o nada. */
const m = vi.hoisted(() => ({
  original: {} as Record<string, unknown>,
  con062: true,
  falla: '' as string,
  sueltas: [] as string[],
  juntas: [] as string[][],
}))

vi.mock('@/lib/db', () => {
  const sql = Object.assign(
    (partes: TemplateStringsArray) => {
      const texto = partes.join('?').replace(/\s+/g, ' ').trim()
      return {
        texto,
        then(ok: (v: unknown) => unknown, mal: (e: unknown) => unknown) {
          m.sueltas.push(texto)
          return Promise.resolve()
            .then(() => responder(texto))
            .then(ok, mal)
        },
      }
    },
    {
      transaction: vi.fn(async (consultas: { texto: string }[]) => {
        const textos = consultas.map((c) => c.texto)
        m.juntas.push(textos)
        if (m.falla && textos.some((t) => t.includes(m.falla))) throw new Error('sin conexión')
        return textos.map((t) => (t.startsWith('UPDATE classroom_assignments') ? [{ id: 1 }, { id: 2 }] : t.startsWith('INSERT INTO teacher_quizzes') ? [{ id: 6 }] : []))
      }),
    },
  )
  return { sql }
})
vi.mock('@/lib/auth-session', () => ({
  getViewer: vi.fn(async () => ({ id: 'doc', email: 'd@x.com', isGuest: false })),
  getTeacherViewer: vi.fn(async () => ({ id: 'doc', email: 'd@x.com' })),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/teacher-quizzes-server', () => ({ getQuizImpact: async () => ({ assignments: [], totalAttempts: 0, totalStudents: 0, requiresDecision: false }) }))
vi.mock('@/lib/diagnostico-server', () => ({ tieneLa062: async () => m.con062 }))

import { PATCH } from './route'

function responder(t: string): unknown {
  if (t.includes('nextval')) return [{ id: 6 }]
  if (t.includes('information_schema.columns')) return [{ marca: false }]
  if (t.includes('pedagogy_context') && t.includes('FROM teacher_quizzes')) return [m.original]
  return []
}

const copiar = () =>
  PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify({ questions: [{ id: 'q1' }], strategy: 'copy' }) }), { params: Promise.resolve({ id: '5' }) })

const QUE_CAMBIA: [string, string][] = [
  ['INSERT INTO teacher_quizzes', 'copia'],
  ['SET tipo = o.tipo', 'tipo'],
  ['SET variante = o.variante', 'variante'],
  ['SET diagnostico_id = NULL', 'original'],
  ['UPDATE diagnostico_resultados_impresos', 'impresos'],
  ['cambio-la-tarea-', 'sin-cambios'], // EQE5.2: antes de mover nada, que la tarea siga como se leyó
  ['UPDATE classroom_assignments', 'asignaciones'],
]
const pasos = (textos: string[]) => textos.flatMap((t) => QUE_CAMBIA.filter(([marca]) => t.includes(marca)).map(([, nombre]) => nombre))

beforeEach(() => {
  Object.assign(m, {
    original: { id: 5, user_id: 'doc', teacher_program_id: 1, title: 'T', subject_name: 'M', mode: 'teorico', status: 'saved', selected_topics: [], question_count: 1, questions: [{ id: 'q1' }], pedagogy_context: null, tipo: 'diagnostico', diagnostico_id: '9' },
    con062: true,
    falla: '',
    sueltas: [],
    juntas: [],
  })
})

describe('EQD2.6 · copiar un diagnóstico, todo junto', () => {
  it('una sola transacción, y la copia ya es diagnóstico cuando recibe las asignaciones', async () => {
    const res = await copiar()
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ quiz: { id: 6, tipo: 'diagnostico' }, copiado: true, reasignadas: 2 })
    expect(m.juntas).toHaveLength(1)
    expect(pasos(m.juntas[0])).toEqual(['copia', 'tipo', 'variante', 'original', 'impresos', 'sin-cambios', 'asignaciones'])
    expect(pasos(m.sueltas)).toEqual([])
  })

  it('si falla en el medio no queda nada hecho, tampoco la copia: ningún paso va por fuera', async () => {
    m.falla = 'SET diagnostico_id = NULL'
    expect((await copiar()).status).toBe(500)
    expect(pasos(m.sueltas)).toEqual([])
  })

  it('sin la 062 la variante no se nombra', async () => {
    m.con062 = false
    expect((await copiar()).status).toBe(200)
    expect(pasos(m.juntas[0])).toEqual(['copia', 'tipo', 'original', 'impresos', 'sin-cambios', 'asignaciones'])
  })

  it('sin la 027 solo se mueven las asignaciones', async () => {
    Object.assign(m.original, { tipo: null, diagnostico_id: null })
    const res = await copiar()
    expect((await res.json()).quiz.tipo).toBe('tarea')
    expect(m.juntas[0]).toHaveLength(3)
    expect(pasos(m.juntas[0])).toEqual(['copia', 'sin-cambios', 'asignaciones'])
  })

  it('una tarea común: toma el tipo y recibe las asignaciones, nada del diagnóstico', async () => {
    Object.assign(m.original, { tipo: 'tarea', diagnostico_id: null })
    expect((await copiar()).status).toBe(200)
    expect(pasos(m.juntas[0])).toEqual(['copia', 'tipo', 'sin-cambios', 'asignaciones'])
  })
})
