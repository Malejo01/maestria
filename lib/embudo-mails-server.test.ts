import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** LS334b · Los mails del embudo (migración 054): sin la tabla devuelve null; los admins no cuentan; las acciones se piden solo de los docentes con mails. */
const m = vi.hoisted(() => ({ respuestas: [] as unknown[], consultas: [] as { texto: string; valores: unknown[] }[], error: null as unknown }))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    m.consultas.push({ texto: partes.join('?').replace(/\s+/g, ' '), valores })
    if (m.error && m.consultas.length === 1) throw m.error
    return (m.respuestas.shift() as unknown[]) ?? []
  }),
}))

import { medirMailsDelEmbudo } from './embudo-mails-server'

const mail = (user: string, extra: Record<string, unknown> = {}) => ({
  user_id: user, name: `Docente ${user}`, email: `${user}@staging.invalid`, tipo: 'bienvenida', estado: 'enviado', creado_el: '2026-12-01T10:00:00Z', abierto_el: null, ...extra,
})

beforeEach(() => {
  m.respuestas = []
  m.consultas = []
  m.error = null
  vi.stubEnv('ADMIN_EMAILS', 'jefa@staging.invalid')
})
afterEach(() => vi.unstubAllEnvs())

describe('medirMailsDelEmbudo', () => {
  it('sin la tabla mails_enviados (42P01): null y la página sigue andando', async () => {
    m.error = { code: '42P01' }
    expect(await medirMailsDelEmbudo()).toBeNull()
    expect(m.consultas).toHaveLength(1)
  })

  it('cualquier otro error se propaga', async () => {
    m.error = new Error('conexión caída')
    await expect(medirMailsDelEmbudo()).rejects.toThrow('conexión caída')
  })

  it('sin mails: resume sin pedir las acciones de nadie (solo la lectura de mails y la de preferencias)', async () => {
    m.respuestas = [[], []]
    const r = await medirMailsDelEmbudo()
    expect(r).not.toBeNull()
    expect(m.consultas).toHaveLength(2)
  })

  it('pide las acciones (materias, intentos, tareas) solo de los docentes con mails, sin los admins, desde el primer mail', async () => {
    m.respuestas = [
      [mail('d1'), mail('d2', { creado_el: '2026-11-20T10:00:00Z' }), mail('adm', { email: 'jefa@staging.invalid' })],
      [{ user_id: 'adm', name: 'Jefa', email: 'jefa@staging.invalid', bienvenida: true, semanal: true, practico: true, baja_total_el: null }],
      [], [], [],
    ]
    await medirMailsDelEmbudo()
    // 1 mails + 1 preferencias + 3 acciones
    expect(m.consultas).toHaveLength(5)
    const acciones = m.consultas.slice(2)
    for (const a of acciones) {
      expect(a.valores[0]).toEqual(['d1', 'd2'])
      expect(a.valores[1]).toBe('2026-11-20T10:00:00.000Z')
    }
    expect(acciones[1].texto).toMatch(/att\.user_id <> c\.teacher_id/)
    expect(acciones[0].texto).toMatch(/'personal'/)
  })
})
