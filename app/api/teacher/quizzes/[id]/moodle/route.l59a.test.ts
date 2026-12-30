import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  docente: { id: 'doc', email: null } as null | { id: string; email: string | null },
  permite: true,
  delCurso: false,
  filas: [] as Record<string, unknown>[],
  pedido: [] as unknown[],
  falla: false,
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (_s: TemplateStringsArray, ...v: unknown[]) => {
    m.pedido = v
    return m.filas
  }),
}))
vi.mock('@/lib/plan-del-panel-server', () => ({ planDelPanel: vi.fn(async () => ({ plan: { permiteImprimirYMoodle: m.permite }, renovar: null })) }))
vi.mock('@/lib/plan-del-curso-server', () => ({ esDeUnCursoSinPlan: vi.fn(async () => m.delCurso) }))
vi.mock('@/lib/moodle-xml', async (original) => {
  const real = await original<typeof import('@/lib/moodle-xml')>()
  return {
    archivoParaMoodle: (...a: Parameters<typeof real.archivoParaMoodle>) => {
      if (m.falla) throw new Error('detalle interno')
      return real.archivoParaMoodle(...a)
    },
  }
})
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { GET } from './route'
import { captureRouteFailure } from '@/lib/observability'
import { MENSAJE_CON_UN_PLAN } from '@/lib/planes'
import { ERRORES_API } from '@/lib/textos'

const pedir = (formato = 'gift', id = '7') => GET(new Request(`http://localhost/x?formato=${formato}`), { params: Promise.resolve({ id }) })

beforeEach(() => {
  Object.assign(m, {
    docente: { id: 'doc', email: null },
    permite: true,
    delCurso: false,
    falla: false,
    filas: [
      {
        id: 7,
        title: 'Límites',
        subject_name: 'Análisis',
        mode: 'mixto',
        status: 'active',
        selected_topics: [{ id: 't', name: 'Límites' }],
        question_count: 1,
        questions: [{ id: 'q1', type: 'true_false', question: 'Es continua', correctAnswer: true, explanation: '' }],
        created_at: '2026-12-29T00:00:00Z',
      },
    ],
  })
})

describe('GET /api/teacher/quizzes/[id]/moodle (L59 K13)', () => {
  it('en el plan gratis contesta 402 y no entrega el archivo', async () => {
    m.permite = false
    const res = await pedir()
    expect(res.status).toBe(402)
    expect(await res.json()).toEqual({ error: MENSAJE_CON_UN_PLAN })
  })

  it('con plan pago, o en un curso del instituto, entrega nombre, contenido y tipo', async () => {
    const pago = await (await pedir('gift')).json()
    expect(pago.nombre).toMatch(/\.txt$/)
    expect(pago.contenido).toContain('Es continua')
    m.permite = false
    m.delCurso = true
    const curso = await pedir('xml')
    expect(curso.status).toBe(200)
    expect((await curso.json()).nombre).toMatch(/\.xml$/)
  })

  it('solo las tareas propias: la consulta filtra por docente, y sin fila es 404', async () => {
    await pedir()
    expect(m.pedido).toEqual([7, 'doc'])
    m.filas = []
    expect((await pedir()).status).toBe(404)
  })

  it('si el XML no pasa la validación, 422 con un texto propio y el detalle al registro', async () => {
    m.falla = true
    const res = await pedir('xml')
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ error: ERRORES_API.moodleNoLoImportaria })
    expect(captureRouteFailure).toHaveBeenCalledWith(expect.objectContaining({ message: 'detalle interno' }), expect.anything())
  })

  it('sin docente, 403; con un id que no es de la base, 400', async () => {
    expect((await pedir('xml', 'abc')).status).toBe(400)
    m.docente = null
    expect((await pedir()).status).toBe(403)
  })
})
