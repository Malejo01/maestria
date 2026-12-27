import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * EQD1.2 (decisión F5) · En el plan Aula, el alta de un alumno no abre un curso de más: se frena antes de crear nada. Acá corre
 * `lib/planes-server` de verdad (solo la base es de mentira), porque el freno es el de las altas individuales.
 */
const m = vi.hoisted(() => ({ sql: vi.fn(), materia: vi.fn(), grupo: vi.fn(), invitacion: vi.fn() }))

vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'docente', email: 'docente@example.com' }) }))
vi.mock('@/lib/alumnos-docente-server', () => ({
  contarAlumnosDelDocente: async () => 0,
  leerMateriasDelDocente: async () => [{ id: 10, nombre: 'Matemática', nivel: 'Secundario', grado: '3er Año' }],
  leerMisAlumnos: vi.fn(),
}))
vi.mock('@/lib/materia-pendiente-server', () => ({ crearMateriaPendiente: m.materia, materiaPendienteIgual: async () => null }))
vi.mock('@/lib/preparacion-server', () => ({ insertarInvitacion: m.invitacion, tieneLa051: async () => true }))
vi.mock('@/lib/onboarding-docente-server', () => ({ asegurarGrupoDe: m.grupo, gruposAbiertosDe: async () => [] }))
vi.mock('@/lib/modalidad-server', () => ({ leerModalidad: async () => 'curso' }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { POST } from './route'

const pedir = (materia: unknown) =>
  POST(new Request('http://localhost/api/teacher/alumnos', { method: 'POST', body: JSON.stringify({ nombre: 'Juan Prueba', nivel: 'Secundario', grado: '3er Año', materia }) }))

beforeEach(() => {
  vi.clearAllMocks()
  delete process.env.ADMIN_EMAILS
  m.sql.mockResolvedValue([{ plan_nivel: 1, plan_vence_el: '2099-01-01T00:00:00Z', prueba_iniciada_el: null, plan_tipo: 'aula', aula_cursos: 1, total: 1 }])
})

describe('plan Aula vigente', () => {
  it.each([
    ['materia sin grupo', { tipo: 'existente', id: 10 }],
    ['materia nueva', { tipo: 'nueva', nombre: 'Física' }],
  ])('%s: 402 y no se crea ni la materia, ni el grupo, ni la invitación', async (_caso, materia) => {
    const res = await pedir(materia)
    expect(res.status).toBe(402)
    expect((await res.json()).plan.motivo).toBe('solo_particular')
    expect(m.materia).not.toHaveBeenCalled()
    expect(m.grupo).not.toHaveBeenCalled()
    expect(m.invitacion).not.toHaveBeenCalled()
  })
})
