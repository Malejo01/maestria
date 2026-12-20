import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * CQ5 · (D7) Quiénes erraron una pregunta: 403 sin docente, 404 para lo ajeno sin leer ninguna respuesta, ids e índice
 * validados, y solo nombres en la respuesta. La lista general (`../route`) no lleva ningún nombre.
 */
const m = vi.hoisted(() => ({ sql: vi.fn(), viewer: vi.fn(), duenio: vi.fn() }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.viewer }))
vi.mock('@/lib/classrooms-server', () => ({ getOwnedClassroom: m.duenio }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: vi.fn(async (f: unknown[]) => f) }))
vi.mock('@/lib/db', () => ({ sql: (...a: unknown[]) => m.sql(...a) }))

import { GET } from './route'
import { GET as LISTA } from '../route'

const llamar = (id = '4', tarea = '9', indice = '1') => GET(new Request('http://x'), { params: Promise.resolve({ id, assignmentId: tarea, indice }) })
const TAREA = { id: 9, solo_user_id: null, solo_invitacion_id: null }
const errada = (u: string, nombre: string, i = 1) => ({
  user_id: u, display_name: nombre, question_id: `q${i}`, question_index: i, question_text: `Consigna ${i}`, question_type: 'multiple_choice',
  options: ['a', 'b'], selected_answer: 0, correct_answer: 1, answer_payload: null, topic_name: 'Tema', is_correct: false,
})

beforeEach(() => {
  Object.values(m).forEach((f) => f.mockReset())
  m.viewer.mockResolvedValue({ id: 'irina' })
  m.duenio.mockResolvedValue({ id: 4 })
})

describe('GET .../preguntas/[indice] (CQ5)', () => {
  it('la docente dueña recibe solo los nombres, ordenados, sin caché', async () => {
    m.sql.mockResolvedValueOnce([TAREA]).mockResolvedValueOnce([errada('u2', 'Bruno'), errada('u1', 'Ana')])
    const res = await llamar()
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    const cuerpo = await res.json()
    expect(cuerpo).toEqual({ nombres: ['Ana', 'Bruno'] })
    expect(JSON.stringify(cuerpo)).not.toMatch(/u1|u2|user/)
    expect(m.duenio).toHaveBeenCalledWith(4, 'irina')
  })

  it('un alumno o un invitado (sin viewer de docente): 403 y no lee nada', async () => {
    m.viewer.mockResolvedValue(null)
    expect((await llamar()).status).toBe(403)
    expect(m.duenio).not.toHaveBeenCalled()
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('otra docente: 404 y el sqlMock no lee nada', async () => {
    m.duenio.mockResolvedValue(null)
    expect((await llamar()).status).toBe(404)
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('una tarea de otro grupo con el grupo propio en la URL: 404 y no se lee ninguna respuesta', async () => {
    m.sql.mockResolvedValueOnce([])
    expect((await llamar('4', '77')).status).toBe(404)
    expect(m.sql).toHaveBeenCalledTimes(1)
    expect((m.sql.mock.calls[0][0] as string[]).join('?')).toContain('c.teacher_id')
    expect(m.sql.mock.calls[0]).toContain('irina')
    expect(m.sql.mock.calls[0]).toContain(77)
  })

  it('ids o índice basura o fuera de rango: 404 sin tocar nada', async () => {
    for (const [g, t, i] of [['x', '9', '1'], ['4', 'abc', '1'], ['0', '9', '1'], ['4', '9', '-1'], ['4', '9', '500'], ['4', '9', '1.5'], ['4', '9', 'x'], ['4', '9', ''], ['4', '2147483648', '1']]) {
      expect((await llamar(g, t, i)).status, `${g}/${t}/${i}`).toBe(404)
    }
    expect(m.duenio).not.toHaveBeenCalled()
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('los extremos del índice valen: 0 y 499', async () => {
    for (const i of ['0', '499']) {
      m.sql.mockReset()
      m.sql.mockResolvedValueOnce([TAREA]).mockResolvedValueOnce([])
      const res = await llamar('4', '9', i)
      expect(res.status).toBe(200)
      expect(await res.json()).toEqual({ nombres: [] })
      expect(m.sql.mock.calls[1]).toContain(Number(i))
    }
  })

  it('si la lectura falla: 500 sin texto técnico', async () => {
    m.sql.mockRejectedValueOnce(new Error('la base se cayó'))
    const res = await llamar()
    expect(res.status).toBe(500)
    expect(JSON.stringify(await res.json())).not.toContain('la base se cayó')
  })
})

describe('la lista general no lleva nombres (CQ5)', () => {
  it('el texto de la respuesta de la lista no contiene ningún nombre sembrado ni user_id', async () => {
    const filas = ['Ana Pérez', 'Bruno Gómez', 'Carla Díaz'].flatMap((nombre, n) => [errada(`uid-${n}`, nombre, 1), errada(`uid-${n}`, nombre, 2)])
    m.sql.mockResolvedValueOnce([TAREA]).mockResolvedValueOnce(filas)
    const res = await LISTA(new Request('http://x'), { params: Promise.resolve({ id: '4', assignmentId: '9' }) })
    const texto = await res.text()
    expect(res.status).toBe(200)
    expect(JSON.parse(texto).preguntas.length).toBeGreaterThan(0)
    for (const prohibido of ['Ana', 'Bruno', 'Carla', 'Pérez', 'Gómez', 'Díaz', 'uid-', 'user_id', 'display_name']) expect(texto).not.toContain(prohibido)
    for (const llamada of m.sql.mock.calls) expect((llamada[0] as string[]).join('?')).not.toContain('display_name')
  })
})
