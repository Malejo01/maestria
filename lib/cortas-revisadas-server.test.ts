import { beforeEach, describe, expect, it, vi } from 'vitest'
import { esperaRevision, esperaRevisionDeLaFila } from './cortas-revisadas'

/**
 * BO3 · La base simulada guarda las respuestas y el intento. Contesta las consultas por su texto y hace, en JS, lo que el SQL
 * hace: las cortas que muestra la lista, el conteo y, sobre todo, el recálculo del intento DESDE LAS RESPUESTAS (como el SQL
 * real). Lo que NO prueba es el texto SQL en sí: eso se mira en staging.
 */
const base = vi.hoisted(() => ({
  dueña: 'docente-dueña',
  respuestas: [] as { id: number; intento: number; is_correct: boolean | null; payload: Record<string, unknown>; creada: string; indice?: number }[],
  intento: { id: 7, total_questions: 4, correct_answers: 0, incorrect_answers: 0, ungraded_answers: 0, score: 0, passed: false },
  consultas: [] as { texto: string; valores: unknown[] }[],
  lotes: [] as string[][],
}))

vi.mock('@/lib/db', () => {
  const texto = (partes: TemplateStringsArray | string) => (typeof partes === 'string' ? partes : partes.join('?')).replace(/\s+/g, ' ').trim()
  /** BO3e: como `MARCA_VALIDA` en SQL: un objeto con valoración conocida. */
  const marca = (p: Record<string, unknown>) => {
    const m = p.corregidaPorDocente
    return typeof m === 'object' && m !== null && !Array.isArray(m) && ['bien', 'parcial', 'mal'].includes((m as { valoracion?: string }).valoracion ?? '')
  }
  /** La condición de «espera» tal como la dice el SQL: is_correct IS NOT TRUE (o parcial de la IA con puntaje) y sin marca. */
  const parcialDeLaIa = (p: Record<string, unknown>) => (p.correccionIa as { parcial?: unknown } | undefined)?.parcial === true && typeof p.puntaje === 'number'
  const espera = (r: { is_correct: boolean | null; payload: Record<string, unknown> }) => (r.is_correct !== true || parcialDeLaIa(r.payload)) && !marca(r.payload)
  const fila = (r: { id: number; intento: number; is_correct: boolean | null; payload: Record<string, unknown>; creada: string; indice?: number }) => ({
    question_index: r.indice, respuesta_id: r.id, question_text: 'Consigna', answer_payload: r.payload, is_correct: r.is_correct, created_at: r.creada, intento_id: r.intento, user_id: 'a1', alumno: 'Ana', grupo: '3° A', title: 'Tarea 1',
  })

  /** El UPDATE del intento: la cuenta sale de las respuestas guardadas, igual que en el SQL real. */
  function recalcularDesdeLasFilas() {
    const filas = base.respuestas.filter((r) => r.intento === base.intento.id)
    const total = Math.max(base.intento.total_questions, filas.length)
    const sin = Math.min(filas.filter((r) => r.is_correct === null).length, total)
    const bien = Math.min(filas.filter((r) => r.is_correct === true).length, total - sin)
    const mal = Math.max(total - bien - sin, 0)
    const nota = total - sin > 0 ? Math.round((bien / (total - sin)) * 1000) / 100 : 0
    Object.assign(base.intento, { correct_answers: bien, incorrect_answers: mal, ungraded_answers: sin, score: nota, passed: nota >= 6 })
    return [{ score: nota, passed: nota >= 6 }]
  }

  function responder(t: string, valores: unknown[]): unknown[] {
    const esDeLaDueña = valores.includes(base.dueña)
    if (t.startsWith('SELECT a.id AS respuesta_id')) {
      if (!esDeLaDueña) return []
      const unica = t.includes('AND a.id = $2')
      const filtro = (r: (typeof base.respuestas)[number]) =>
        unica
          ? r.id === valores[1]
          : t.includes('AND NOT ((a.is_correct IS NOT TRUE')
            ? !espera(r) && ('correccionIa' in r.payload || marca(r.payload))
            : espera(r)
      return base.respuestas.filter(filtro).map(fila)
    }
    if (t.startsWith('SELECT COUNT(*)')) return esDeLaDueña ? [{ n: base.respuestas.filter(espera).length }] : [{ n: 0 }]
    if (t.startsWith('SELECT a.answer_payload')) {
      const r = base.respuestas.find((x) => x.id === valores[1])
      return esDeLaDueña && r ? [{ answer_payload: r.payload }] : []
    }
    if (t.startsWith('SELECT att.id')) return [{ id: base.intento.id }]
    if (t.startsWith('UPDATE quiz_answers')) {
      const r = base.respuestas.find((x) => x.id === valores[2])!
      r.is_correct = valores[0] as boolean
      r.payload = JSON.parse(valores[1] as string)
      return []
    }
    if (t.startsWith('WITH r AS') && t.includes('UPDATE quiz_attempts')) return recalcularDesdeLasFilas()
    return []
  }

  const registrar = (t: string, valores: unknown[]) => {
    base.consultas.push({ texto: t, valores })
    return responder(t, valores)
  }
  const sql = Object.assign(
    async (partes: TemplateStringsArray, ...valores: unknown[]) => registrar(texto(partes), valores),
    {
      query: async (t: string, valores: unknown[] = []) => registrar(texto(t), valores),
      transaction: vi.fn(async (consultas: Promise<unknown>[]) => {
        base.lotes.push(base.consultas.slice(-consultas.length).map((c) => c.texto))
        return Promise.all(consultas)
      }),
    },
  )
  return { sql }
})

import { CONDICION_ESPERA, contarCortasParaRevisar, cortaDeLaDocente, cortasParaRevisar, revisarCorta } from './cortas-revisadas-server'

const AHORA = new Date('2026-12-10T22:00:00Z')

beforeEach(() => {
  base.consultas = []
  base.lotes = []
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

  it('las que esperan nunca se pierden detrás de las otras: van en su propia lectura, con tope propio', async () => {
    await cortasParaRevisar(base.dueña)
    const [esperan, otras] = base.consultas
    expect(esperan.texto).toContain(`AND ${CONDICION_ESPERA} ORDER BY`)
    expect(otras.texto).toContain(`NOT (${CONDICION_ESPERA})`)
    expect(esperan.texto).toMatch(/LIMIT 200$/)
  })
})

describe('BO3d · una sola definición de «espera revisión»', () => {
  const CASOS: Record<string, unknown>[] = [
    { is_correct: false, payload: { correccionIa: { isCorrect: false, feedback: 'x' } } },
    { is_correct: false, payload: { selectedText: 'a' } }, // anterior a BO3
    { is_correct: null, payload: { gradingStatus: 'ungraded' } },
    { is_correct: false, payload: { gradingStatus: 'ungraded' } },
    { is_correct: true, payload: { correccionIa: { isCorrect: true, feedback: null } } },
    // EQE2.1: la parcial de la IA que resta nota espera; la de antes, que suma entera, no.
    { is_correct: true, payload: { correccionIa: { isCorrect: true, feedback: null, parcial: true }, puntaje: 0.5 } },
    { is_correct: true, payload: { correccionIa: { isCorrect: true, feedback: null, parcial: true } } },
    { is_correct: true, payload: { selectedText: 'a' } },
    { is_correct: false, payload: { corregidaPorDocente: { valoracion: 'bien', nota: null, el: 'x' } } },
    { is_correct: true, payload: { corregidaPorDocente: { valoracion: 'bien', nota: null, el: 'x' } } },
    // BO3e: la clave está pero la marca no vale: sigue esperando, en SQL y en TS.
    { is_correct: false, payload: { corregidaPorDocente: { valoracion: 'excelente', nota: null, el: 'x' } } },
    { is_correct: false, payload: { corregidaPorDocente: 'bien' } },
    { is_correct: null, payload: { corregidaPorDocente: {} } },
    { is_correct: true, payload: { corregidaPorDocente: { valoracion: 'excelente' } } }, // la IA la dio por buena: no espera
  ]

  it('el contador de «Hoy», las que la lista pone primero y el predicado puro dicen lo mismo, caso por caso', async () => {
    base.respuestas = CASOS.map((c, i) => ({ id: 10 + i, intento: 7, is_correct: c.is_correct as boolean | null, payload: c.payload as Record<string, unknown>, creada: '2026-12-10T10:00:00Z' }))
    const esperadas = base.respuestas.filter((r) => esperaRevisionDeLaFila(r.payload, r.is_correct)).map((r) => r.id)
    const lista = await cortasParaRevisar(base.dueña)
    const primeras = lista.filter((c) => esperaRevision(c)).map((c) => c.respuestaId)
    expect(primeras.sort()).toEqual(esperadas.sort())
    expect(await contarCortasParaRevisar(base.dueña)).toBe(esperadas.length)
    expect(esperadas).toHaveLength(8)
  })

  it('BO3e · el SQL valida la marca como leerMarcaDelDocente: objeto con valoración conocida', () => {
    expect(CONDICION_ESPERA).toContain("jsonb_typeof(a.answer_payload->'corregidaPorDocente') = 'object'")
    expect(CONDICION_ESPERA).toContain("a.answer_payload->'corregidaPorDocente'->>'valoracion' IN ('bien','parcial','mal')")
    expect(CONDICION_ESPERA).not.toContain("? 'corregidaPorDocente'")
  })

  it('BO3f · sin marca la condición no da NULL: la marca va envuelta en COALESCE(..., false)', () => {
    // En SQL, NULL = 'object' es NULL y NOT NULL también: sin el COALESCE, el WHERE descartaba las cortas sin revisar.
    expect(CONDICION_ESPERA).toMatch(/NOT COALESCE\(jsonb_typeof\(a\.answer_payload->'corregidaPorDocente'\) = 'object' AND .+, false\)$/)
  })

  it('el contador y la lista usan el mismo texto de condición y el mismo origen (sin tareas no hay corta, sin ensayos)', async () => {
    await cortasParaRevisar(base.dueña)
    await contarCortasParaRevisar(base.dueña)
    const [lista, , contador] = base.consultas
    for (const q of [lista, contador]) {
      expect(q.texto, 'filtra por la docente').toContain('c.teacher_id = $1')
      expect(q.texto, 'solo de tareas').toContain('JOIN classroom_assignments asg ON asg.id = att.assignment_id')
      expect(q.texto, 'sin ensayos ni tipos de Moodle').toContain("a.answer_payload ->> 'tipo' IS NULL")
      expect(q.texto, 'misma condición').toContain(CONDICION_ESPERA)
    }
  })
})

describe('BO3 · revisar recalcula el intento', () => {
  it('Bien sobre una mal de la IA: pasa a correcta, queda la marca y sube la nota', async () => {
    const corta = (await cortaDeLaDocente(base.dueña, 2))!
    const r = await revisarCorta(base.dueña, corta, 'bien', 'Era válida.', AHORA)
    expect(r).toMatchObject({ correcta: true, nota: 10, aprobado: true })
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

  it('el lote: primero se bloquea el intento, después la respuesta y al final el intento, recalculado desde las filas', async () => {
    await revisarCorta(base.dueña, (await cortaDeLaDocente(base.dueña, 2))!, 'bien', null, AHORA)
    const [lote] = base.lotes
    expect(lote).toHaveLength(3)
    expect(lote[0]).toContain('FOR UPDATE')
    expect(lote[1]).toMatch(/^UPDATE quiz_answers/)
    expect(lote[2]).toMatch(/UPDATE quiz_attempts/)
    // La cuenta sale de las respuestas, no de un número leído antes (ningún parámetro lleva la cuenta).
    expect(lote[2]).toContain('FROM quiz_attempts att LEFT JOIN quiz_answers x')
  })

  it('dos revisiones del mismo intento que se cruzan no descuadran la cuenta', async () => {
    const dos = (await cortaDeLaDocente(base.dueña, 2))!
    const tres = (await cortaDeLaDocente(base.dueña, 3))!
    // Las dos leyeron el intento «viejo» y recién después escriben, una tras otra.
    await Promise.all([revisarCorta(base.dueña, dos, 'bien', null, AHORA), revisarCorta(base.dueña, tres, 'mal', null, AHORA)])
    // 1, 2 y 4 bien; la 3 quedó mal: 3 / 4 = 7,5 (con un delta leído antes, la última escritura pisaba a la otra).
    expect(base.intento).toMatchObject({ correct_answers: 3, incorrect_answers: 1, ungraded_answers: 0, score: 7.5, passed: true })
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
    await expect(revisarCorta('otra-docente', corta, 'bien', null, AHORA)).rejects.toThrow()
    expect(base.respuestas.find((x) => x.id === 2)!.payload).not.toHaveProperty('corregidaPorDocente')
    expect(base.lotes).toEqual([])
  })

  it('las lecturas previas y las escrituras llevan a la docente', async () => {
    await revisarCorta(base.dueña, (await cortaDeLaDocente(base.dueña, 2))!, 'bien', null, AHORA)
    const previa = base.consultas.find((q) => q.texto.startsWith('SELECT a.answer_payload'))!
    expect(previa.texto).toContain('c.teacher_id =')
    expect(previa.texto).toContain('JOIN classroom_assignments asg')
    for (const q of base.consultas.filter((x) => /^UPDATE|^WITH r AS/.test(x.texto))) {
      expect(q.texto, q.texto.slice(0, 40)).toContain('c.teacher_id =')
      expect(q.valores, 'lleva el id de la docente').toContain(base.dueña)
    }
  })
})

describe('L44 · C568: las preguntas van en el orden de la tarea', () => {
  it('las de un intento llegan por question_index aunque la base las devuelva al revés', async () => {
    base.respuestas = [2, 1, 0].map((n) => ({ id: 10 + n, intento: 7, is_correct: false, payload: { selectedText: `r${n}` }, creada: '2026-12-28T10:00:00Z', indice: n }))
    const lista = await cortasParaRevisar(base.dueña)
    expect(lista.map((c) => c.respuesta)).toEqual(['r0', 'r1', 'r2'])
    expect(base.consultas[0].texto).toContain('a.question_index')
  })
})
