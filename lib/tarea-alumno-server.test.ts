import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS313b · Los rechazos de abrirTareaParaCorregir (la comprobación que comparten el latido en vivo, la corrección
 * pregunta por pregunta y la pista). El «DB» responde por el texto de la consulta, así que valen igual con el conteo de
 * intentos en una consulta aparte o dentro de la principal.
 */
const { sqlMock, datos } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  datos: { miembro: true, usados: 0, maxIntentos: null as number | null, grupo: 'open', opensAt: null as string | null, dueAt: null as string | null, soloUser: null as string | null, tipo: null as string | null },
}))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (f: unknown[]) => f }))

import { abrirTareaParaCorregir } from './tarea-alumno-server'

const preguntas = [{ id: 'q1', type: 'multiple_choice', question: 'Elegí', options: ['A', 'B'], correctAnswer: 1, topicId: 't', topicName: 'T', explanation: '' }]

beforeEach(() => {
  vi.clearAllMocks()
  Object.assign(datos, { miembro: true, usados: 0, maxIntentos: null, grupo: 'open', opensAt: null, dueAt: null, soloUser: null, tipo: null })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('FROM classroom_assignments a')) {
      if (!datos.miembro) return []
      return [
        {
          id: 7,
          classroom_id: 3,
          opens_at: datos.opensAt,
          due_at: datos.dueAt,
          max_attempts: datos.maxIntentos,
          classroom_status: datos.grupo,
          questions: preguntas,
          tipo: datos.tipo,
          solo_user_id: datos.soloUser,
          solo_invitacion_id: null,
          intentos_usados: datos.usados,
        },
      ]
    }
    if (q.includes('FROM quiz_attempts')) return [{ attempts_used: datos.usados }]
    return []
  })
})

describe('abrirTareaParaCorregir · rechazos', () => {
  it('no es miembro del grupo (o la tarea no existe): 404, sin preguntas', async () => {
    datos.miembro = false
    expect(await abrirTareaParaCorregir('ana', 7)).toEqual({ ok: false, status: 404, error: 'No encontramos ese cuestionario en tus aulas.' })
  })

  it('la tarea es de otro alumno: 403', async () => {
    datos.soloUser = 'beto'
    expect(await abrirTareaParaCorregir('ana', 7)).toEqual({ ok: false, status: 403, error: 'Este cuestionario es para otro alumno.' })
  })

  it('la tarea individual es de ella: se abre', async () => {
    datos.soloUser = 'ana'
    expect((await abrirTareaParaCorregir('ana', 7)).ok).toBe(true)
  })

  it('el grupo está cerrado: 403 «Cerrado por tu docente»', async () => {
    datos.grupo = 'closed'
    expect(await abrirTareaParaCorregir('ana', 7)).toEqual({ ok: false, status: 403, error: 'Cerrado por tu docente' })
  })

  it('todavía no abre: 403', async () => {
    datos.opensAt = '2999-01-01T00:00:00.000Z'
    expect(await abrirTareaParaCorregir('ana', 7)).toEqual({ ok: false, status: 403, error: 'Todavía no abre' })
  })

  it('ya venció: 403', async () => {
    datos.dueAt = '2000-01-01T00:00:00.000Z'
    expect(await abrirTareaParaCorregir('ana', 7)).toEqual({ ok: false, status: 403, error: 'Vencida' })
  })

  it('usó todos los intentos: 403', async () => {
    datos.usados = 2
    datos.maxIntentos = 2
    expect(await abrirTareaParaCorregir('ana', 7)).toEqual({ ok: false, status: 403, error: 'Sin intentos disponibles' })
  })
})

describe('abrirTareaParaCorregir · tarea abierta', () => {
  it('devuelve las preguntas completas, el grupo y los intentos usados', async () => {
    datos.usados = 1
    datos.maxIntentos = 3
    const r = await abrirTareaParaCorregir('ana', 7)
    expect(r).toMatchObject({ ok: true, tipo: 'tarea', classroomId: 3, intentosUsados: 1 })
    if (r.ok) expect(r.preguntas.map((p) => [p.id, (p as { correctAnswer?: unknown }).correctAnswer])).toEqual([['q1', 1]])
  })

  it('un diagnóstico sale como diagnostico; cualquier otro valor, tarea', async () => {
    datos.tipo = 'diagnostico'
    expect(await abrirTareaParaCorregir('ana', 7)).toMatchObject({ ok: true, tipo: 'diagnostico' })
    datos.tipo = 'otra-cosa'
    expect(await abrirTareaParaCorregir('ana', 7)).toMatchObject({ ok: true, tipo: 'tarea' })
  })

  it('P1 liviano: una tarea abierta se comprueba con 1 consulta (los destinatarios van aparte)', async () => {
    await abrirTareaParaCorregir('ana', 7)
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })
})
