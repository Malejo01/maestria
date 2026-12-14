import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS334 · Quién paga: el plan de docente lo paga la docente; el pase de alumno, el alumno con cuenta dueño de la materia. */
const m = vi.hoisted(() => ({ docente: vi.fn(), viewer: vi.fn(), materia: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.docente, getViewer: m.viewer }))
vi.mock('@/lib/autodidacta-server', () => ({ materiaParaElPase: m.materia }))

import { pagadorDelPedido } from './pagador-del-pedido'
import type { PedidoDePago } from './pagos'

const plan = (p: string, extra: Record<string, unknown> = {}) => ({ plan: p, ...extra }) as unknown as PedidoDePago

beforeEach(() => {
  vi.clearAllMocks()
})

describe('pagadorDelPedido', () => {
  it('un plan de docente lo paga la docente (con su email, sin materia)', async () => {
    m.docente.mockResolvedValue({ id: 'doc-1', email: 'doc@staging.invalid' })
    expect(await pagadorDelPedido(plan('particular'))).toEqual({ ok: true, id: 'doc-1', email: 'doc@staging.invalid', materia: null })
    expect(m.viewer).not.toHaveBeenCalled()
  })

  it('un plan de docente sin docente en sesión: 401 (un alumno no paga el plan de docente)', async () => {
    m.docente.mockResolvedValue(null)
    expect(await pagadorDelPedido(plan('aula'))).toEqual({ ok: false, status: 401 })
  })

  it('el email ausente de la docente queda en null', async () => {
    m.docente.mockResolvedValue({ id: 'doc-1' })
    expect(await pagadorDelPedido(plan('particular'))).toMatchObject({ ok: true, email: null })
  })

  it('el pase de alumno lo paga el alumno con cuenta, dueño de esa materia', async () => {
    m.viewer.mockResolvedValue({ id: 'al-1', isGuest: false, email: 'al@staging.invalid' })
    m.materia.mockResolvedValue({ id: 7, nombre: 'Historia', fechaExamen: null })
    expect(await pagadorDelPedido(plan('pase_alumno', { materia: 7 }))).toEqual({ ok: true, id: 'al-1', email: 'al@staging.invalid', materia: 'Historia' })
    expect(m.materia).toHaveBeenCalledWith('al-1', 7)
  })

  it('el pase sin sesión o de un invitado: 401, y no se mira la materia', async () => {
    m.viewer.mockResolvedValue(null)
    expect(await pagadorDelPedido(plan('pase_alumno', { materia: 7 }))).toEqual({ ok: false, status: 401 })
    m.viewer.mockResolvedValue({ id: 'guest_x', isGuest: true, email: null })
    expect(await pagadorDelPedido(plan('pase_alumno', { materia: 7 }))).toEqual({ ok: false, status: 401 })
    expect(m.materia).not.toHaveBeenCalled()
  })

  it('el pase de una materia ajena o inexistente, o sin materia: 404', async () => {
    m.viewer.mockResolvedValue({ id: 'al-1', isGuest: false, email: null })
    m.materia.mockResolvedValue(null)
    expect(await pagadorDelPedido(plan('pase_alumno', { materia: 99 }))).toEqual({ ok: false, status: 404 })
    expect(await pagadorDelPedido(plan('pase_alumno'))).toEqual({ ok: false, status: 404 })
  })
})
