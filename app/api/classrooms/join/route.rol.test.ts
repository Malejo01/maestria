/** EQC1.7 · Quien entra por el link de un grupo es alumno: la cuenta sin rol queda con el suyo, y a quien ya tiene uno no se le toca. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { consultas, estado, getViewer, captureRouteFailure } = vi.hoisted(() => ({
  consultas: [] as { texto: string; valores: unknown[] }[],
  estado: { fallaElRol: false },
  getViewer: vi.fn(),
  captureRouteFailure: vi.fn(),
}))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?').replace(/\s+/g, ' ')
    consultas.push({ texto, valores })
    if (texto.includes('is_onboarded') && estado.fallaElRol) throw new Error('base caída')
    return texto.includes('FROM classrooms c') ? [{ id: 2, name: '3.º A', status: 'open', teacher_program_id: 7, teacher_id: 'doc', subject_name: 'Matemática' }] : []
  }),
}))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure, captureGuestJoinCapReached: vi.fn() }))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ motivoSinLugarEnElGrupo: vi.fn(async () => null) }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues: vi.fn() }))
vi.mock('@/lib/invitacion-al-entrar-server', () => ({ pendientesDelGrupo: vi.fn(async () => []), invitacionPorNombre: () => null, usarInvitacion: vi.fn() }))

import { POST } from './route'

const entrar = (extra: object = {}) => POST(new Request('http://x/api/classrooms/join', { method: 'POST', body: JSON.stringify({ code: 'ABC234', ...extra }) }))
const delRol = () => consultas.filter((c) => c.texto.includes('is_onboarded'))

beforeEach(() => {
  consultas.length = 0
  estado.fallaElRol = false
  vi.clearAllMocks()
})

describe('POST /api/classrooms/join · EQC1.7, el rol', () => {
  it('una cuenta que entra queda como alumna solo si todavía no eligió, y nunca si es docente', async () => {
    getViewer.mockResolvedValue({ id: 'u1', displayName: 'Ana', isGuest: false })
    expect((await entrar()).status).toBe(200)
    expect(delRol()).toHaveLength(1)
    const { texto, valores } = delRol()[0]
    expect(valores).toEqual(['u1'])
    // La condición va en la misma consulta: no hay lectura previa que pueda quedar vieja.
    expect(texto).toMatch(/SET role = 'ALUMNO', is_onboarded = TRUE/)
    expect(texto).toMatch(/WHERE id = \? AND is_onboarded IS NOT TRUE AND \(role IS NULL OR role = 'ALUMNO'\)/)
  })

  it('quien eligió «Soy docente» y no terminó la bienvenida entra, pero no queda como alumno', async () => {
    getViewer.mockResolvedValue({ id: 'u1', displayName: 'Ana', isGuest: false })
    expect((await entrar({ eligioDocente: true })).status).toBe(200)
    expect(delRol()).toHaveLength(0)
  })

  it('quien ya estaba y vuelve sin nombre conserva el que anotó su docente; con un nombre nuevo, cambia', async () => {
    getViewer.mockResolvedValue({ id: 'u1', displayName: 'juani.p', isGuest: false })
    await entrar()
    await entrar({ displayName: 'Juana Pérez' })
    const altas = consultas.filter((c) => c.texto.includes('INSERT INTO classroom_members'))
    expect(altas[0].texto).toMatch(/CASE WHEN \?::boolean AND classroom_members\.status = 'active' THEN classroom_members\.display_name ELSE EXCLUDED\.display_name END/)
    expect(altas.map((a) => a.valores.at(-1))).toEqual([true, false])
  })

  it('un invitado no pasa por ahí', async () => {
    getViewer.mockResolvedValue({ id: 'guest_1', displayName: 'Ana', isGuest: true })
    expect((await entrar()).status).toBe(200)
    expect(delRol()).toHaveLength(0)
  })

  it('si no se puede guardar el rol, entra igual y queda registrado', async () => {
    getViewer.mockResolvedValue({ id: 'u1', displayName: 'Ana', isGuest: false })
    estado.fallaElRol = true
    expect((await entrar()).status).toBe(200)
    expect(captureRouteFailure).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ operation: 'rol-de-alumno' }))
  })
})
