import { beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from './route'
import { olvidarLa068 } from '@/lib/materia-personal-server'

/**
 * M1. Reintentar el guardado de un resultado no crea dos intentos: con un
 * `clientAttemptId` que ya está guardado, save-result devuelve 200 con el
 * intento existente y no inserta nada. Sin la 029 (la columna no existe), el
 * id se ignora y se guarda como siempre.
 */

interface Consulta {
  texto: string
  valores: unknown[]
}

const ejecutadas: Consulta[] = []
const enTransaccion: Consulta[][] = []
let responder: (c: Consulta) => unknown = () => []
let fallarTransaccion: unknown = null

vi.mock('@/lib/db', () => {
  const sql = Object.assign(
    (strings: TemplateStringsArray, ...valores: unknown[]) => {
      const consulta = { texto: strings.join('?').replace(/\s+/g, ' ').trim(), valores }
      // Igual que el driver: la consulta corre recién cuando alguien la espera.
      return {
        consulta,
        then(ok: (v: unknown) => unknown, mal: (e: unknown) => unknown) {
          ejecutadas.push(consulta)
          return Promise.resolve()
            .then(() => (consulta.texto.startsWith('SELECT id FROM users WHERE id') ? [{ id: 'alumno-1' }] : responder(consulta)))
            .then(ok, mal)
        },
      }
    },
    {
      transaction: vi.fn(async (consultas: { consulta: Consulta }[]) => {
        if (fallarTransaccion) throw fallarTransaccion
        enTransaccion.push(consultas.map((c) => c.consulta))
        return []
      }),
    },
  )
  return { sql }
})
vi.mock('@/lib/mail-practico-server', () => ({ avisarQuePractico: vi.fn(async () => null) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({
  getViewer: vi.fn().mockResolvedValue({ id: 'alumno-1', role: 'ALUMNO', isGuest: false, displayName: 'Clara', email: null }),
}))


function pedido(cuerpo: Record<string, unknown>) {
  return new Request('http://localhost/api/quiz/save-result', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      subject: 'Matemática',
      mode: 'practico',
      topics: [{ id: 't1', name: 'Inecuaciones' }],
      totalQuestions: 1,
      correctAnswers: 1,
      ungradedAnswers: 0,
      score: 10,
      answers: [
        {
          type: 'true_false',
          questionId: 'q1',
          questionText: 'El sentido de la desigualdad se invierte.',
          isCorrect: true,
          selectedAnswer: true,
          correctAnswer: true,
          topic: 't1',
          topicName: 'Inecuaciones',
          explanation: '',
        },
      ],
      ...cuerpo,
    }),
  })
}

beforeEach(() => {
  ejecutadas.length = 0
  enTransaccion.length = 0
  fallarTransaccion = null
  responder = () => []
  olvidarLa068()
})

/** La base con la 068 (la columna existe) y una materia personal 57 de 'alumno-1'. */
const conLa068 = (c: Consulta) => {
  if (c.texto.includes('nextval')) return [{ id: 700 }]
  if (c.texto.includes('information_schema.columns')) return [{ '?column?': 1 }]
  if (c.texto.includes('FROM teacher_programs') && c.texto.includes('personal = TRUE')) return c.valores[0] === 57 && c.valores[1] === 'alumno-1' ? [{ id: 57 }] : []
  return []
}
const vinculos = () => (enTransaccion[0] ?? []).filter((c) => c.texto.includes('materia_personal_id'))

describe('BJ7 · save-result guarda de qué materia personal es el intento', () => {
  it('con la 068, una materia personal del alumno: escribe materia_personal_id', async () => {
    responder = conLa068
    const res = await POST(pedido({ materiaPersonalId: 57 }))
    expect(res.status).toBe(200)
    expect(vinculos()).toHaveLength(1)
    expect(vinculos()[0].valores).toEqual([57, 700])
  })

  it('una materia que no es personal o no es suya: no escribe nada', async () => {
    responder = conLa068
    await POST(pedido({ materiaPersonalId: 99 }))
    expect(vinculos()).toHaveLength(0)
  })

  it('un intento de una tarea nunca se vincula a una materia personal', async () => {
    responder = (c) => (c.texto.includes('classroom_assignments') ? [] : conLa068(c))
    const res = await POST(pedido({ materiaPersonalId: 57, assignmentId: 12 }))
    expect(vinculos()).toHaveLength(0)
    expect(res.status).not.toBe(500)
  })

  it('sin la 068 (la columna no existe) guarda como siempre, sin consultar la materia', async () => {
    responder = (c) => (c.texto.includes('nextval') ? [{ id: 701 }] : [])
    const res = await POST(pedido({ materiaPersonalId: 57 }))
    expect(res.status).toBe(200)
    expect(vinculos()).toHaveLength(0)
    expect(ejecutadas.some((c) => c.texto.includes('FROM teacher_programs'))).toBe(false)
  })

  it('si la consulta de la columna falla no rompe el guardado', async () => {
    responder = (c) => {
      if (c.texto.includes('information_schema')) throw new Error('boom')
      return c.texto.includes('nextval') ? [{ id: 702 }] : []
    }
    const res = await POST(pedido({ materiaPersonalId: 57 }))
    expect(res.status).toBe(200)
    expect(vinculos()).toHaveLength(0)
  })

  it('una práctica común (sin materiaPersonalId) no lo escribe', async () => {
    responder = conLa068
    await POST(pedido({}))
    expect(vinculos()).toHaveLength(0)
  })
})
