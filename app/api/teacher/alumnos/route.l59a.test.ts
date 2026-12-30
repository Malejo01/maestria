/** L59 (K9) · En un grupo de un curso del instituto el servidor tampoco suma por nombre: esa invitación casi no se puede usar. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ delCurso: vi.fn(), insertar: vi.fn(), grupo: vi.fn(), crear: vi.fn() }))
vi.mock('@/lib/grupo-del-curso-server', () => ({ gruposDelCursoDeLaDocente: m.delCurso }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'docente', email: 'docente@example.com' }) }))
vi.mock('@/lib/alumnos-docente-server', () => ({
  leerMateriasDelDocente: async () => [{ id: 10, nombre: 'Matemática', nivel: 'Secundario', grado: '3er Año' }],
  leerMisAlumnos: vi.fn(),
}))
vi.mock('@/lib/materia-pendiente-server', () => ({ crearMateriaPendiente: m.crear, materiaPendienteIgual: async () => null }))
vi.mock('@/lib/preparacion-server', () => ({ insertarInvitacion: m.insertar, tieneLa051: async () => true, mismoNombreEnElCurso: async () => ({ invitaciones: [], esMiembro: false }) }))
vi.mock('@/lib/onboarding-docente-server', () => ({ asegurarGrupoDe: m.grupo, gruposAbiertosDe: async () => [] }))
vi.mock('@/lib/modalidad-server', () => ({ leerModalidad: async () => 'curso' }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaSumarAlumno: async () => null }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { CURSO_DEL_INSTITUTO } from '@/lib/textos'
import { POST } from './route'

const pedir = () =>
  POST(new Request('http://localhost/api/teacher/alumnos', { method: 'POST', body: JSON.stringify({ nombre: 'Juan Prueba', materia: { tipo: 'existente', id: 10 } }) }))

beforeEach(() => {
  vi.clearAllMocks()
  m.grupo.mockResolvedValue({ id: 5, codigo: 'ABC234' })
  m.insertar.mockResolvedValue(1)
})

describe('POST /api/teacher/alumnos (L59 K9)', () => {
  it('materia de un curso del instituto: 409 y no se crea nada', async () => {
    m.delCurso.mockResolvedValue({ codigos: [], grupos: [], materias: [10] })
    const res = await pedir()
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: CURSO_DEL_INSTITUTO.mandarElLinkDelCurso, soloPorElInstituto: true })
    expect(m.grupo).not.toHaveBeenCalled()
    expect(m.insertar).not.toHaveBeenCalled()
  })
  it('materia común: como siempre', async () => {
    m.delCurso.mockResolvedValue({ codigos: [], grupos: [], materias: [99] })
    expect((await pedir()).status).toBe(200)
    expect(m.insertar).toHaveBeenCalled()
  })
})
