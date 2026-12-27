import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQD8.2 · La docente no se suma a su propio grupo; otra docente que cursa con ella, sí. */
const m = vi.hoisted(() => ({ consultas: [] as string[], viewer: { id: 'doc', isGuest: false, displayName: 'Profe' } }))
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
import { ERRORES_API } from '@/lib/textos'

const unirse = () => POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ code: 'ABC234' }) }))
const escrituras = () => m.consultas.filter((t) => /\b(INSERT INTO|UPDATE|DELETE FROM)\b/.test(t))

beforeEach(() => {
  m.consultas.length = 0
})

describe('EQD8.2 · el grupo propio', () => {
  it('contesta que es suyo y no escribe nada', async () => {
    m.viewer = { id: 'doc', isGuest: false, displayName: 'Profe' }
    const res = await unirse()
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: ERRORES_API.eseGrupoEsTuyo, grupoPropio: true })
    expect(escrituras()).toEqual([])
  })

  it('otra docente se suma como siempre', async () => {
    m.viewer = { id: 'otra', isGuest: false, displayName: 'Colega' }
    expect((await unirse()).status).toBe(200)
    expect(escrituras().some((t) => t.includes('INSERT INTO classroom_members'))).toBe(true)
  })
})
