import { beforeEach, describe, expect, it, vi } from 'vitest'

/** La consigna viaja solo en la primera fila de cada pregunta: el SQL tiene que saber a quiénes alcanza la tarea, no solo el filtro de después. */
const m = vi.hoisted(() => ({ tarea: {} as Record<string, unknown>, valores: [] as unknown[] }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (filas: unknown[]) => filas }))
vi.mock('@/lib/db', () => ({
  sql: async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?')
    if (texto.includes('FROM classroom_assignments a')) return [{ id: 7, quiz_id: 5, quiz_program_id: 4, quiz_questions: [], ...m.tarea }]
    const lugar = partes.findIndex((p) => p.startsWith('::text[] IS NULL OR att.user_id = ANY('))
    m.valores = [valores[lugar - 1], valores[lugar]]
    return []
  },
}))
import { masErradasDeLaTarea } from './preguntas-de-la-tarea-server'

beforeEach(() => {
  m.valores = []
})

describe('masErradasDeLaTarea · a quiénes lee', () => {
  it.each([
    ['del grupo: a todos', {}, null],
    ['para uno: solo a esa persona', { solo_user_id: 'ana' }, ['ana']],
    ['para una invitación sin usar: a nadie', { solo_invitacion_id: '9' }, []],
    ['para varios: a los de la lista', { para_varios: true, destinatarios: [{ user_id: 'ana' }, { user_id: 'beto' }, { invitation_id: 3 }] }, ['ana', 'beto']],
    ['para varios, con la lista vacía: a nadie', { para_varios: true, destinatarios: [] }, []],
  ])('%s', async (_caso, tarea, esperado) => {
    m.tarea = tarea
    await masErradasDeLaTarea('doc', 1, 7)
    expect(m.valores).toEqual([esperado, esperado])
  })
})
