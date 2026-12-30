import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  esMiembro: false,
  vinoPorElLink: false,
  altas: 0,
  disponibles: true,
  cursos: [{ id: 5, programaId: 40 }] as { id: number; programaId: number }[],
  programaDelGrupo: 40 as number | null,
  pendientes: [] as { id: number; nombre: string }[],
  viewer: null as null | { id: string; isGuest: boolean; displayName: string },
  fallaLaLectura: false,
}))

vi.mock('@/lib/db', () => {
  const sql = async (strings: TemplateStringsArray) => {
    const t = strings.join('?')
    if (t.includes('c.join_code =')) return [{ id: 2, name: 'Comisión A', status: 'open', teacher_program_id: 7, teacher_id: 'doc', subject_name: 'Análisis' }]
    if (t.includes('/* materia-del-grupo */')) return [{ programa_compartido_id: m.programaDelGrupo }]
    if (t.includes('/* ya-es-del-curso */')) {
      if (m.fallaLaLectura) throw new Error('caída')
      return m.esMiembro || m.vinoPorElLink ? [{ si: 1 }] : []
    }
    if (t.includes('INSERT INTO classroom_members')) {
      m.altas += 1
      return []
    }
    return []
  }
  return { sql: Object.assign(sql, { transaction: async (c: Promise<unknown>[]) => Promise.all(c) }) }
})
vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn(async () => m.viewer) }))
vi.mock('@/lib/cursos-institucion-server', () => ({
  cursosDisponibles: vi.fn(async () => m.disponibles),
  cursosDeLaDocente: vi.fn(async () => m.cursos),
}))
vi.mock('@/lib/duenio-del-pedido-server', () => ({ esPantallaDeQuienPide: vi.fn(async () => true) }))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: vi.fn(async () => 'grupos') }))
vi.mock('@/lib/planes-server', () => ({ motivoSinLugarEnElGrupo: vi.fn(async () => null) }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues: vi.fn() }))
vi.mock('@/lib/origen-server', () => ({ registrarOrigen: vi.fn() }))
vi.mock('@/lib/links-personales-server', () => ({ hayInvitadoConEseNombre: vi.fn(async () => false) }))
vi.mock('@/lib/classroom-guest-cap', () => ({
  GUEST_CAP_REACHED_MESSAGE: 'tope',
  classroomDailyNewGuestLimit: () => 100,
  countNewGuestsInClassroom: vi.fn(async () => 0),
  crearInvitadoEnGrupo: vi.fn(async () => {
    m.altas += 1
    return true
  }),
}))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'g', guestCookieOptions: () => ({}), newGuestId: () => 'guest_1', signGuestToken: async () => 't' }))
vi.mock('@/lib/invitacion-al-entrar-server', async () => {
  const real = await vi.importActual<typeof import('@/lib/invitacion-al-entrar-server')>('@/lib/invitacion-al-entrar-server')
  return { invitacionPorNombre: real.invitacionPorNombre, pendientesDelGrupo: vi.fn(async () => m.pendientes), usarInvitacion: vi.fn(async () => true) }
})
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn(), captureGuestJoinCapReached: vi.fn() }))

import { POST } from './route'
import { CURSO_DEL_INSTITUTO } from '@/lib/textos'

const entrar = (cuerpo: Record<string, unknown> = {}) =>
  POST(new Request('http://localhost/api/classrooms/join', { method: 'POST', body: JSON.stringify({ code: 'ABC234', ...cuerpo }) }))

const cuenta = { id: '10', isGuest: false, displayName: 'Ana Paz' }

beforeEach(() => {
  Object.assign(m, { esMiembro: false, vinoPorElLink: false, altas: 0, disponibles: true, cursos: [{ id: 5, programaId: 40 }], programaDelGrupo: 40, pendientes: [], viewer: null, fallaLaLectura: false })
})

describe('K9 · el grupo de un curso del instituto', () => {
  it('con el código suelto, una cuenta no se suma y lee el aviso', async () => {
    m.viewer = cuenta
    const res = await entrar()
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: CURSO_DEL_INSTITUTO.soloPorElInstituto, soloPorElInstituto: true })
    expect(m.altas).toBe(0)
  })

  it('un invitado sin invitación no se crea, con nombre o sin él', async () => {
    expect((await entrar({ displayName: 'Juan Sosa' })).status).toBe(403)
    expect((await entrar()).status).toBe(403)
    expect(m.altas).toBe(0)
  })

  it('quien ya vino por el link del curso entra', async () => {
    m.viewer = cuenta
    m.vinoPorElLink = true
    expect((await entrar()).status).toBe(200)
    expect(m.altas).toBe(1)
  })

  it('quien ya está en el grupo vuelve a entrar', async () => {
    m.viewer = { ...cuenta, isGuest: true }
    m.esMiembro = true
    expect((await entrar()).status).toBe(200)
  })

  it('la invitación por nombre de ese grupo entra, con cuenta o sin ella', async () => {
    m.pendientes = [{ id: 3, nombre: 'Ana Paz' }]
    m.viewer = cuenta
    expect((await entrar()).status).toBe(200)
    m.viewer = null
    expect((await entrar({ invitacionId: 3 })).status).toBe(200)
    expect((await entrar({ displayName: 'ana paz' })).status).toBe(200)
  })

  it('sin nombre todavía y con invitaciones esperando, pide el nombre como siempre', async () => {
    m.pendientes = [{ id: 3, nombre: 'Ana Paz' }]
    const res = await entrar()
    expect(res.status).toBe(400)
    expect((await res.json()).needsName).toBe(true)
  })

  it('un grupo que no es del curso, los cursos apagados o la lectura caída: como siempre', async () => {
    m.viewer = cuenta
    m.programaDelGrupo = 41
    expect((await entrar()).status).toBe(200)
    m.programaDelGrupo = 40
    m.disponibles = false
    expect((await entrar()).status).toBe(200)
    m.disponibles = true
    m.fallaLaLectura = true
    expect((await entrar()).status).toBe(200)
  })
})
