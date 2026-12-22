import { beforeEach, describe, expect, it, vi } from 'vitest'

/** AT3 · «Quién falta» devuelve también a los invitados que no entraron, sólo en tareas de todo el grupo. */
const estado = vi.hoisted(() => ({ paraVarios: false, soloInvitacion: null as string | null }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => ({ id: 'irina', email: 'i@x' })) }))
vi.mock('@/lib/classrooms-server', () => ({
  getOwnedClassroom: vi.fn(async () => ({ id: 4 })),
  parseOptionalDate: vi.fn(),
  parseOptionalPositiveInt: vi.fn(),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({ invitadosSinEntrarDelGrupo: async () => [{ id: 9, nombre: 'Camila Paz' }, { id: 12, nombre: 'Otro' }] }))
vi.mock('@/lib/destinatarios-server', () => ({
  conDestinatarios: async (filas: Record<string, unknown>[]) => filas.map((f) => (estado.paraVarios ? { ...f, para_varios: true, destinatarios: [{ user_id: 'ana' }] } : f)),
}))
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray) => {
    const texto = strings.join('?')
    if (texto.includes('FROM classroom_assignments a')) return Promise.resolve([{ id: 10, title: 'Fracciones', solo_user_id: null, solo_invitacion_id: estado.soloInvitacion }])
    return Promise.resolve([{ member_id: 1, user_id: 'ana', display_name: 'Ana', is_verified: true, intentos: 0, mejor: null, promedio: null, ultimo: null }])
  },
}))

import { GET } from './route'

const leer = async () => (await GET(new Request('http://x'), { params: Promise.resolve({ id: '4', assignmentId: '10' }) })).json()

beforeEach(() => {
  estado.paraVarios = false
  estado.soloInvitacion = null
})

describe('GET assignments/[assignmentId] (AT3)', () => {
  it('una tarea de todo el grupo trae a los invitados que no entraron', async () => {
    const { invitados } = await leer()
    expect(invitados).toEqual([{ id: 9, nombre: 'Camila Paz' }, { id: 12, nombre: 'Otro' }])
  })

  it('una tarea para varios (052) sin invitados entre sus destinatarios no los trae', async () => {
    estado.paraVarios = true
    const { invitados } = await leer()
    expect(invitados).toEqual([])
  })

  it('EQB1.2b · una tarea individual a un invitado que no entró trae a ese invitado y a nadie más', async () => {
    estado.soloInvitacion = '9'
    const { invitados } = await leer()
    expect(invitados).toEqual([{ id: 9, nombre: 'Camila Paz' }])
  })
})
