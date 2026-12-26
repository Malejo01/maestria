import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQC6.7 · Unirse desde la lista de otra persona (un celular, dos alumnos) no suma ni renombra a quien está ahora. */
const m = vi.hoisted(() => ({ consultas: [] as string[], viewer: { id: 'guest_beto', isGuest: true, displayName: 'Beto' } as unknown }))
vi.mock('@/lib/db', () => ({
  sql: async (partes: TemplateStringsArray) => {
    const texto = partes.join('?').replace(/\s+/g, ' ')
    m.consultas.push(texto)
    return texto.includes('FROM classrooms c') ? [{ id: 5, name: 'Grupo', status: 'open', teacher_program_id: 1, teacher_id: 'doc', subject_name: 'Mate' }] : []
  },
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn(), captureGuestJoinCapReached: vi.fn() }))
vi.mock('@/lib/origen-server', () => ({ registrarOrigen: vi.fn() }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues: vi.fn() }))
vi.mock('@/lib/vista-del-grupo-server', () => ({ pendientesSinRomper: async () => [], vistaDelGrupo: vi.fn() }))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ motivoSinLugarEnElGrupo: async () => null }))
vi.mock('@/lib/invitacion-al-entrar-server', () => ({ invitacionPorNombre: () => null, usarInvitacion: vi.fn() }))

import { POST } from './route'

const unirse = (extra: Record<string, unknown>) => POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ code: 'ABC234', displayName: 'Ana', ...extra }) }))
const escrituras = () => m.consultas.filter((t) => /\b(INSERT INTO|UPDATE|DELETE FROM)\b/.test(t))

beforeEach(() => {
  m.consultas.length = 0
})

describe('POST /api/classrooms/join · duenio (EQC6.7)', () => {
  it('desde la lista de otra persona: 409 antes de escribir', async () => {
    const res = await unirse({ duenio: 'guest_ana' })
    expect(res.status).toBe(409)
    expect((await res.json()).codigo).toBe('resultado_de_otra_cuenta')
    expect(escrituras()).toEqual([])
  })

  it.each([{ duenio: 'guest_beto' }, {}])('con la lista propia o sin dueño (%o), entra como siempre', async (extra) => {
    const res = await unirse(extra)
    expect(res.status).toBe(200)
    expect(escrituras().some((t) => t.includes('INSERT INTO classroom_members'))).toBe(true)
  })
})
