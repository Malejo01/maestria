import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS489 · Las lecturas del informe van en paralelo, pero el permiso se comprueba antes: de un grupo ajeno no se lee nada. */
const m = vi.hoisted(() => ({ sql: vi.fn(), extras: vi.fn(), invitados: vi.fn(), lista: vi.fn(), duenio: vi.fn() }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => ({ id: 'irina', email: 'i@x' })) }))
vi.mock('@/lib/classrooms-server', () => ({ getOwnedClassroom: m.duenio }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({ invitadosSinEntrarDelGrupo: m.invitados }))
vi.mock('@/lib/practica-extra-server', () => ({ practicasExtraDelGrupo: m.extras }))
vi.mock('@/lib/destinatarios-server', () => ({ tareasConLista: m.lista, conDestinatarios: vi.fn(async (f: unknown[]) => f) }))
vi.mock('@/lib/db', () => ({ sql: (...a: unknown[]) => { m.sql(...a); return Promise.resolve([]) } }))

import { GET } from './route'

beforeEach(() => Object.values(m).forEach((f) => f.mockReset()))

describe('LS489 · informe del grupo: el permiso va antes que las lecturas', () => {
  it('un grupo que no es del docente da 404 y no lee tareas, alumnos, prácticas ni invitados', async () => {
    m.duenio.mockResolvedValue(null)
    const res = await GET(new Request('http://x'), { params: Promise.resolve({ id: '4' }) })
    expect(res.status).toBe(404)
    expect(m.lista).not.toHaveBeenCalled()
    expect(m.sql).not.toHaveBeenCalled()
    expect(m.extras).not.toHaveBeenCalled()
    expect(m.invitados).not.toHaveBeenCalled()
  })

  it('un grupo propio lee todo junto: las seis lecturas arrancan antes de que termine ninguna', async () => {
    m.duenio.mockResolvedValue({ id: 4, name: 'G', subject_name: 'M', nivel: 'Secundario', grado: '3' })
    m.lista.mockResolvedValue([])
    const abiertas: string[] = []
    let liberar!: () => void
    const puerta = new Promise<void>((r) => (liberar = r))
    m.extras.mockImplementation(async () => { abiertas.push('extras'); await puerta; return new Map() })
    m.invitados.mockImplementation(async () => { abiertas.push('invitados'); await puerta; return [] })
    const respuesta = GET(new Request('http://x'), { params: Promise.resolve({ id: '4' }) })
    await new Promise((r) => setTimeout(r, 20))
    expect(abiertas.sort()).toEqual(['extras', 'invitados'])
    liberar()
    expect((await respuesta).status).toBe(200)
  })
})
