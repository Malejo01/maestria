import { beforeEach, describe, expect, it, vi } from 'vitest'
import { preguntasDeEjemplo } from '@/lib/pregunta-alumno.ejemplos'
import { olvidarLa057, olvidarLa070, tieneLa057 } from '@/lib/respuestas-reveladas-server'

/**
 * AL0 · Las respuestas correctas no viajan al alumno antes de responder.
 *
 *  - GET /api/student/assignments/[id]: las preguntas salen sin respuesta.
 *  - POST .../corregir: la respuesta y la explicación vuelven DESPUÉS de responder;
 *    nada en un diagnóstico; respeta la ventana y los intentos.
 *  - POST /api/quiz/save-result: una tarea se vuelve a corregir en el servidor.
 *
 * La base está simulada con una sola tarea; la IA de la respuesta corta, también.
 */
interface Consulta {
  texto: string
  valores: unknown[]
}

const m = vi.hoisted(() => ({
  viewer: { id: 'beto', role: 'ALUMNO', isGuest: false, displayName: 'Beto', email: null } as Record<string, unknown> | null,
  tarea: null as Record<string, unknown> | null,
  intentosUsados: 0,
  ejecutadas: [] as { texto: string; valores: unknown[] }[],
  transaccion: [] as { texto: string; valores: unknown[] }[][],
  ia: vi.fn(),
  tabla: true,
  tablaFalla: false,
  col070: false,
  feedbacks: new Map<string, string>(),
  filas: new Map<string, { seleccion: unknown; is_correct: boolean | null; veredicto: string | null }>(),
}))

vi.mock('@/lib/db', () => {
  const sql = Object.assign(
    (partes: TemplateStringsArray, ...valores: unknown[]) => {
      const consulta: Consulta = { texto: partes.join('?').replace(/\s+/g, ' ').trim(), valores }
      return {
        consulta,
        then(ok: (v: unknown) => unknown, mal: (e: unknown) => unknown) {
          m.ejecutadas.push(consulta)
          return Promise.resolve()
            .then(() => responder(consulta))
            .then(ok, mal)
        },
      }
    },
    {
      transaction: vi.fn(async (consultas: { consulta: Consulta }[]) => {
        m.transaccion.push(consultas.map((c) => c.consulta))
        return []
      }),
    },
  )
  return { sql }
})

function responder(c: Consulta): unknown[] {
  const t = c.texto
  // LS313: el conteo de intentos viaja en la consulta principal (subselect).
  if (t.includes('FROM classroom_assignments a') && t.includes('JOIN classroom_members m')) return m.tarea ? [{ ...m.tarea, intentos_usados: m.intentosUsados }] : []
  if (t.includes('FROM classroom_assignments a') && t.includes('JOIN teacher_quizzes q') && t.includes('SELECT q.questions')) {
    return m.tarea ? [{ questions: m.tarea.questions }] : []
  }
  if (t.includes('SELECT COUNT(*)::int') && t.includes('quiz_attempts')) return [{ attempts_used: m.intentosUsados, used: m.intentosUsados }]
  if (t.includes('SELECT tipo FROM teacher_quizzes')) return [{ tipo: m.tarea?.tipo ?? 'tarea' }]
  if (t.includes("to_jsonb(q) ->> 'tipo'") && !t.includes('classroom_members')) return [{ tipo: m.tarea?.tipo ?? 'tarea' }]
  // BO3 · la 070 (la columna del motivo).
  if (t.includes('information_schema.columns') && t.includes("'feedback'")) return m.col070 ? [{ ok: 1 }] : []
  if (t.startsWith('UPDATE respuestas_reveladas SET feedback')) {
    const [fb, user, asg, preg, clave] = c.valores as [string, string, number, string, number]
    const k = [user, asg, preg, clave].join('|')
    if (!m.feedbacks.has(k)) m.feedbacks.set(k, fb)
    return []
  }
  if (t.startsWith('SELECT question_id, feedback FROM respuestas_reveladas')) {
    const [user, asg, clave] = c.valores as [string, number, number]
    return [...m.feedbacks.entries()].filter(([k]) => k.startsWith(`${user}|${asg}|`) && k.endsWith(`|${clave}`)).map(([k, feedback]) => ({ question_id: k.split('|')[2], feedback }))
  }
  if (t.includes("to_regclass('respuestas_reveladas')") && m.tablaFalla) throw new Error('conexión caída')
  if (t.includes("to_regclass('respuestas_reveladas')")) return [{ tabla: m.tabla ? 'respuestas_reveladas' : null }]
  if (t.includes('INSERT INTO respuestas_reveladas')) {
    const [user, asg, preg, clave, seleccion, isCorrect, veredicto] = c.valores as [string, number, string, number, string, boolean | null, string | null]
    const k = [user, asg, preg, clave].join('|')
    if (m.filas.has(k)) return []
    const fila = { seleccion: JSON.parse(seleccion), is_correct: isCorrect, veredicto }
    m.filas.set(k, fila)
    return t.includes('RETURNING') ? [fila] : []
  }
  if (t.includes('FROM respuestas_reveladas')) {
    const [user, asg, a, b] = c.valores as [string, number, string | number, number?]
    if (b !== undefined) {
      const f = m.filas.get([user, asg, a, b].join('|'))
      return f ? [f] : []
    }
    return [...m.filas.entries()].filter(([k]) => k.startsWith(`${user}|${asg}|`) && k.endsWith(`|${a}`)).map(([k, f]) => ({ question_id: k.split('|')[2], ...f }))
  }
  if (t.includes('nextval')) return [{ id: 900 }]
  if (t.includes('SELECT id FROM users')) return [{ id: 'beto' }]
  return []
}

vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn(async () => m.viewer) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: vi.fn(async (filas: unknown[]) => filas) }))
vi.mock('@/lib/mail-practico-server', () => ({ avisarQuePractico: vi.fn(async () => null) }))
vi.mock('@/lib/racha-server', () => ({ anotarIntentoEnLaRacha: vi.fn(async () => null) }))
vi.mock('@/lib/a-reforzar-server', () => ({ resolverPorAciertos: vi.fn(async () => []) }))
vi.mock('@/lib/tipos-moodle-server', () => ({ laBaseAceptaElTipo: vi.fn(async () => true) }))
vi.mock('@/app/api/quiz/grade-short-answer/route', () => ({ POST: (req: Request) => m.ia(req) }))

import { POST as corregir } from '@/app/api/student/assignments/[id]/corregir/route'
import { POST as guardarResultado } from '@/app/api/quiz/save-result/route'

const FILA = {
  id: 12,
  classroom_id: 4,
  opens_at: null,
  due_at: null,
  max_attempts: 1,
  classroom_status: 'open',
  teacher_program_id: 31,
  quiz_id: 5,
  title: 'Tarea',
  mode: 'practico',
  question_count: preguntasDeEjemplo.length,
  questions: preguntasDeEjemplo,
  selected_topics: [],
  subject_name: 'Matemática',
  tipo: 'tarea',
  solo_user_id: null,
  solo_invitacion_id: null,
}

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer = { id: 'beto', role: 'ALUMNO', isGuest: false, displayName: 'Beto', email: null }
  m.tarea = { ...FILA }
  m.intentosUsados = 0
  m.ejecutadas = []
  m.transaccion = []
  m.ia.mockReset()
  m.tabla = true
  m.tablaFalla = false
  m.filas.clear()
  m.col070 = false
  m.feedbacks.clear()
  olvidarLa057()
  olvidarLa070()
})

const corregirUna = (cuerpo: unknown) =>
  corregir(
    new Request('http://x/api/student/assignments/12/corregir', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
    }),
    { params: Promise.resolve({ id: '12' }) },
  )

const q = (id: string) => preguntasDeEjemplo.find((p) => p.id === id)!

const mcMal = { type: 'multiple_choice', value: 0 }
const mcBien = { type: 'multiple_choice', value: 2 }
const pedirMc = (seleccion: unknown) => corregirUna({ questionId: 'mc', seleccion })

describe('057 · la primera selección queda fijada', () => {
  it('dos /corregir en paralelo: el que pierde recibe la corrección de la selección que ganó', async () => {
    const [a, b] = await Promise.all([pedirMc(mcMal), pedirMc(mcBien)])
    const [ra, rb] = [await a.json(), await b.json()]
    expect(ra.isCorrect).toBe(rb.isCorrect)
    expect(ra.seleccionFijada).toEqual(rb.seleccionFijada)
    expect(m.filas.size).toBe(1)
  })

  it('una consulta que falla se comporta como sin tabla (no da 500) y el «no» se recuerda unos minutos', async () => {
    m.tablaFalla = true
    const res = await pedirMc(mcBien)
    expect(res.status).toBe(200)
    expect((await res.json()).isCorrect).toBe(true)
    expect(m.filas.size).toBe(0)
    m.tablaFalla = false
    m.tabla = false
    olvidarLa057()
    expect(await tieneLa057(1_000)).toBe(false)
    m.tabla = true
    expect(await tieneLa057(1_000 + 60_000)).toBe(false) // todavía recuerda el no
    expect(await tieneLa057(1_000 + 6 * 60_000)).toBe(true)
  })

  it('una segunda selección distinta devuelve la corrección de la primera', async () => {
    const primera = await (await pedirMc(mcMal)).json()
    expect(primera.isCorrect).toBe(false)
    const segunda = await (await pedirMc(mcBien)).json()
    expect(segunda.isCorrect).toBe(false)
    expect(segunda.seleccionFijada).toEqual(mcMal)
  })

  it('un intento nuevo (ya guardó uno) vuelve a empezar', async () => {
    await pedirMc(mcMal)
    m.tarea = { ...FILA, max_attempts: 3 }
    m.intentosUsados = 1
    expect((await (await pedirMc(mcBien)).json()).isCorrect).toBe(true)
  })

  it('sin respuesta no hay corrección: null, hueco vacío o texto en blanco dan 400 y no fijan nada', async () => {
    for (const [id, seleccion] of [
      ['mc', { type: 'multiple_choice', value: null }],
      ['tf', { type: 'true_false', value: null }],
      ['nu', { type: 'numeric', value: null }],
      ['ma', { type: 'matching', value: [null, null, null] }],
      ['gs', { type: 'gapselect', value: [null, null, null] }],
      ['mr', { type: 'multiple_response', value: [] }],
      ['sa', { type: 'short_answer', value: '   ' }],
    ] as const) {
      const res = await corregirUna({ questionId: id, seleccion })
      expect(res.status, id).toBe(400)
      expect(await res.text(), id).not.toContain('correctAnswer')
    }
    expect(m.filas.size).toBe(0)
  })

  it('respuesta corta: la segunda vez no vuelve a llamar a la IA', async () => {
    m.ia.mockResolvedValue(new Response(JSON.stringify({ isCorrect: false }), { status: 200 }))
    await corregirUna({ questionId: 'sa', seleccion: { type: 'short_answer', value: 'una cosa' } })
    const otra = await (await corregirUna({ questionId: 'sa', seleccion: { type: 'short_answer', value: 'otra' } })).json()
    expect(otra.isCorrect).toBe(false)
    expect(m.ia).toHaveBeenCalledTimes(1)
  })

  it('sin la 057 anda como antes: corrige lo que mande y no guarda nada', async () => {
    m.tabla = false
    expect((await (await pedirMc(mcMal)).json()).isCorrect).toBe(false)
    expect((await (await pedirMc(mcBien)).json()).isCorrect).toBe(true)
    expect(m.filas.size).toBe(0)
  })

  it('save-result usa la selección fijada, no la que mande el cliente', async () => {
    m.tarea = { ...FILA, questions: [q('mc')], question_count: 1 }
    await pedirMc(mcMal) // fijó la mala
    const res = await guardarResultado(
      new Request('http://x/api/quiz/save-result', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: 'M', mode: 'practico', topics: [], totalQuestions: 1, correctAnswers: 1, ungradedAnswers: 0, score: 10, assignmentId: 12,
          // El cliente cambia de idea y manda la correcta.
          answers: [{ questionId: 'mc', isCorrect: true, seleccionServidor: mcBien }],
        }),
      }),
    )
    expect(res.status).toBe(200)
    const intento = m.transaccion[0].find((c) => c.texto.includes('INSERT INTO quiz_attempts'))!
    expect(intento.valores.slice(5, 11)).toEqual([1, 0, 1, 0, 0, false])
  })
})

describe('BO3 · 070 · el motivo de la IA queda guardado y viaja a la respuesta', () => {
  const cortaConIa = async () => {
    m.tarea = { ...FILA, questions: [q('sa')], question_count: 1 }
    m.ia.mockResolvedValue(new Response(JSON.stringify({ isCorrect: false, feedback: 'Te faltó nombrar el proceso.' }), { status: 200 }))
    const res = await corregirUna({ questionId: 'sa', seleccion: { type: 'short_answer', value: 'una cosa' } })
    const cuerpo = await res.json()
    const guardar = await guardarResultado(
      new Request('http://x/api/quiz/save-result', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: 'M', mode: 'practico', topics: [], totalQuestions: 1, correctAnswers: 0, ungradedAnswers: 0, score: 0, assignmentId: 12,
          answers: [{ questionId: 'sa', seleccionServidor: { type: 'short_answer', value: 'una cosa' }, veredicto: cuerpo.veredicto }],
        }),
      }),
    )
    expect(guardar.status).toBe(200)
    const filaDeRespuesta = m.transaccion[0].find((c) => c.texto.includes('INSERT INTO quiz_answers'))!
    const payload = (filaDeRespuesta.valores[8] as string[]).find((v) => typeof v === 'string' && v.includes('acceptedAnswers')) as string
    return { cuerpo, payload: JSON.parse(payload) as Record<string, unknown> }
  }

  it('con la 070: /corregir guarda el motivo, se lo devuelve al alumno y save-result lo deja en la respuesta', async () => {
    m.col070 = true
    const { cuerpo, payload } = await cortaConIa()
    expect(cuerpo.feedback).toBe('Te faltó nombrar el proceso.')
    expect([...m.feedbacks.values()]).toEqual(['Te faltó nombrar el proceso.'])
    expect(payload.correccionIa).toEqual({ isCorrect: false, feedback: 'Te faltó nombrar el proceso.' })
  })

  it('sin la 070: no se guarda nada, el alumno lo ve igual y la respuesta queda sin motivo («no quedó guardado»)', async () => {
    const { cuerpo, payload } = await cortaConIa()
    expect(cuerpo.feedback).toBe('Te faltó nombrar el proceso.')
    expect(m.feedbacks.size).toBe(0)
    expect(payload.correccionIa).toEqual({ isCorrect: false, feedback: null })
  })

  it('una resolución local (correcta sola) no deja corrección de la IA', async () => {
    m.tarea = { ...FILA, questions: [q('sa')], question_count: 1 }
    m.col070 = true
    const res = await guardarResultado(
      new Request('http://x/api/quiz/save-result', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject: 'M', mode: 'practico', topics: [], totalQuestions: 1, correctAnswers: 1, ungradedAnswers: 0, score: 10, assignmentId: 12, answers: [{ questionId: 'sa', seleccionServidor: { type: 'short_answer', value: 'RESPUESTA-ACEPTADA-1' } }] }),
      }),
    )
    expect(res.status).toBe(200)
    const fila = m.transaccion[0].find((c) => c.texto.includes('INSERT INTO quiz_answers'))!
    expect((fila.valores[8] as string[]).find((v) => typeof v === 'string' && v.includes('acceptedAnswers'))).not.toContain('correccionIa')
  })
})
