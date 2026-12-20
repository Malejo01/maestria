import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * CQ5 · Quiénes erraron una pregunta: el dueño se comprueba en el SQL (si la tarea no es suya no se lee ninguna respuesta),
 * solo salen nombres, y cuenta lo mismo que `armarMasErradas`. La base simulada anota cada consulta.
 */
const m = vi.hoisted(() => ({ sql: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: (...a: unknown[]) => m.sql(...a) }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: vi.fn(async (f: unknown[]) => f) }))

import { quienesErraronLaPregunta } from './quienes-erraron-server'
import { armarMasErradas } from './preguntas-de-la-tarea'

const TAREA = { id: 9, solo_user_id: null, solo_invitacion_id: null }
/** Una respuesta del primer intento de un miembro activo, como la lee la lista general. */
const resp = (u: string, nombre: string, i: number, ok: boolean) => ({
  user_id: u, display_name: nombre, question_id: `q${i}`, question_index: i, question_text: `Consigna ${i}`, question_type: 'multiple_choice',
  options: ['a', 'b'], selected_answer: 0, correct_answer: 1, answer_payload: null, topic_name: 'Tema', is_correct: ok,
})
const SQL = (n: number) => (m.sql.mock.calls[n][0] as string[]).join('?')

beforeEach(() => m.sql.mockReset())

describe('quienesErraronLaPregunta (CQ5)', () => {
  it('otra docente o una tarea de otro grupo: null y no se lee ninguna respuesta', async () => {
    m.sql.mockResolvedValueOnce([])
    expect(await quienesErraronLaPregunta('otra', 4, 9, 1)).toBeNull()
    expect(m.sql).toHaveBeenCalledTimes(1)
    expect(SQL(0)).toContain('c.teacher_id')
    expect(SQL(0)).not.toContain('quiz_answers')
    expect(m.sql.mock.calls[0]).toContain('otra')
  })

  it('el dueño está en las dos consultas, y la de respuestas filtra por la pregunta y por errada, con LIMIT', async () => {
    m.sql.mockResolvedValueOnce([TAREA]).mockResolvedValueOnce([])
    await quienesErraronLaPregunta('irina', 4, 9, 2)
    for (const n of [0, 1]) {
      expect(SQL(n)).toContain('c.teacher_id')
      expect(m.sql.mock.calls[n]).toContain('irina')
    }
    expect(SQL(1)).toMatch(/question_index = \?/)
    expect(SQL(1)).toContain('is_correct = false')
    expect(SQL(1)).toContain("m.status = 'active'")
    expect(SQL(1)).toMatch(/LIMIT/)
    expect(m.sql.mock.calls[1]).toContain(2)
  })

  it('devuelve solo nombres, ordenados en español y sin repetir a nadie', async () => {
    m.sql.mockResolvedValueOnce([TAREA]).mockResolvedValueOnce([resp('u3', 'Óscar', 1, false), resp('u1', 'Bruno', 1, false), resp('u2', 'Ana', 1, false), resp('u2', 'Ana', 1, false)])
    const nombres = await quienesErraronLaPregunta('irina', 4, 9, 1)
    expect(nombres).toEqual(['Ana', 'Bruno', 'Óscar'])
    expect(JSON.stringify(nombres)).not.toMatch(/u1|u2|u3/)
  })

  it('una tarea para un solo alumno nombra solo a su destinatario', async () => {
    m.sql.mockResolvedValueOnce([{ ...TAREA, solo_user_id: 'u1' }]).mockResolvedValueOnce([resp('u1', 'Ana', 1, false), resp('u2', 'Bruno', 1, false)])
    expect(await quienesErraronLaPregunta('irina', 4, 9, 1)).toEqual(['Ana'])
  })

  it('una fila acertada o sin nombre no suma', async () => {
    m.sql.mockResolvedValueOnce([TAREA]).mockResolvedValueOnce([resp('u1', 'Ana', 1, true), resp('u2', '  ', 1, false), resp('u3', 'Carla', 1, false)])
    expect(await quienesErraronLaPregunta('irina', 4, 9, 1)).toEqual(['Carla'])
  })

  describe('consistencia con «Las que más erraron»', () => {
    // Las filas que deja el SQL del primer intento de miembros activos: el miembro dado de baja (u5) no está, y el segundo
    // intento correcto de u2 tampoco (cuenta el primero, errado).
    const primerIntento = [
      resp('u1', 'Ana', 1, false), resp('u2', 'Bruno', 1, false), resp('u3', 'Carla', 1, true), resp('u4', 'Dora', 1, true),
      resp('u1', 'Ana', 2, true), resp('u2', 'Bruno', 2, false), resp('u3', 'Carla', 2, false), resp('u4', 'Dora', 2, false),
    ]
    const leidas = (i: number, filas: typeof primerIntento) => filas.filter((f) => f.question_index === i)

    it('nombres.length es igual a erraron de esa pregunta', async () => {
      const lista = armarMasErradas(primerIntento)
      for (const p of lista) {
        m.sql.mockReset()
        m.sql.mockResolvedValueOnce([TAREA]).mockResolvedValueOnce(leidas(p.indice, primerIntento).filter((f) => f.is_correct === false))
        expect((await quienesErraronLaPregunta('irina', 4, 9, p.indice))?.length).toBe(p.erraron)
      }
      expect(lista.map((p) => p.erraron)).toEqual([3, 2])
    })

    it('con una tarea para dos alumnos las dos cuentas coinciden (las filas de los demás no suman)', async () => {
      const dos = { ...TAREA, destinatarios: [{ user_id: 'u1' }, { user_id: 'u2' }], para_varios: true }
      const lista = armarMasErradas(primerIntento.filter((f) => f.user_id === 'u1' || f.user_id === 'u2'))
      const p = lista.find((x) => x.indice === 1)!
      m.sql.mockResolvedValueOnce([dos]).mockResolvedValueOnce(primerIntento.filter((f) => f.question_index === 1 && f.is_correct === false))
      const nombres = await quienesErraronLaPregunta('irina', 4, 9, 1)
      expect(nombres).toEqual(['Ana', 'Bruno'])
      expect(nombres?.length).toBe(p.erraron)
    })
  })
})
