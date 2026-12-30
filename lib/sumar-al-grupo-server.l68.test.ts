import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L68-2 · Lo que necesita quien suma a alguien a un grupo sin pasar por el código (LTI). Los casos de la ruta siguen en `route*.test.ts`. */
const m = vi.hoisted(() => ({ sql: vi.fn(), soloPorElInstituto: vi.fn(), sinLugar: vi.fn(), crear: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn(), captureGuestJoinCapReached: vi.fn() }))
vi.mock('@/lib/grupo-del-curso-server', () => ({ soloEntraPorElInstituto: m.soloPorElInstituto }))
vi.mock('@/lib/planes-server', () => ({ motivoSinLugarEnElGrupo: m.sinLugar }))
vi.mock('@/lib/vista-del-grupo-server', () => ({ pendientesSinRomper: vi.fn(async () => []) }))
vi.mock('@/lib/links-personales-server', () => ({ hayInvitadoConEseNombre: vi.fn(async () => false) }))
vi.mock('@/lib/classroom-guest-cap', () => ({ GUEST_CAP_REACHED_MESSAGE: 'tope', classroomDailyNewGuestLimit: () => 40, countNewGuestsInClassroom: vi.fn(async () => 0), crearInvitadoEnGrupo: m.crear }))
vi.mock('@/lib/origen-server', () => ({ registrarOrigen: vi.fn() }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues: vi.fn() }))

import { sumarAlGrupo } from './sumar-al-grupo-server'

const grupo = { id: 80, name: 'Grupo Ficticio', status: 'open', teacher_id: 'doc-1', subject_name: 'Materia Ficticia' }
const quien = vi.fn(async () => null)
const pedido = { nombre: '', invitacionId: null }

beforeEach(() => {
  vi.clearAllMocks()
  quien.mockResolvedValue(null)
  m.soloPorElInstituto.mockResolvedValue(false)
  m.sinLugar.mockResolvedValue(null)
  m.crear.mockResolvedValue(true)
})

describe('L68-2 · sumarAlGrupo', () => {
  it('un grupo cerrado se rechaza sin preguntar quién es', async () => {
    const r = await sumarAlGrupo({ ...grupo, status: 'closed' }, quien, pedido)
    expect(r.estado).toBe(403)
    expect(quien).not.toHaveBeenCalled()
    expect(m.sql).not.toHaveBeenCalled()
  })
  it('sin identidad ni nombre pide el nombre', async () => {
    const r = await sumarAlGrupo(grupo, quien, pedido)
    expect(r).toMatchObject({ estado: 400, cuerpo: { needsName: true } })
    expect(m.crear).not.toHaveBeenCalled()
  })
  it('un invitado nuevo vuelve con su id: la cookie la pone quien llama', async () => {
    const r = await sumarAlGrupo(grupo, quien, { ...pedido, nombre: 'Alumna Ficticia' })
    expect(r.estado).toBe(200)
    expect(r.cuerpo).toMatchObject({ classroomId: 80, isGuest: true, createdGuest: true })
    expect(r.invitadoNuevo).toEqual(expect.any(String))
    expect(m.crear).toHaveBeenCalledWith({ classroomId: 80, guestId: r.invitadoNuevo, nombre: 'Alumna Ficticia', limite: 40 })
  })
  it('con el curso sin lugar no crea a nadie', async () => {
    m.sinLugar.mockResolvedValue('sin_lugar')
    const r = await sumarAlGrupo(grupo, quien, { ...pedido, nombre: 'Alumna Ficticia' })
    expect(r).toMatchObject({ estado: 402, cuerpo: { grupoSinLugar: true } })
    expect(r.invitadoNuevo).toBeUndefined()
    expect(m.crear).not.toHaveBeenCalled()
  })
})
