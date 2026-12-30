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
    if (t.includes('/* docente-del-grupo */')) return [{ teacher_id: 'doc' }]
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
vi.mock('@/lib/plan-del-curso-server', () => ({
  gruposDeSusCursos: vi.fn(async (_docente: string, programaId: number) => ({ materias: [], grupos: programaId === m.programaDelGrupo ? [2] : [] })),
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

import { GET, POST } from './route'
import { CURSO_DEL_INSTITUTO } from '@/lib/textos'

const entrar = (cuerpo: Record<string, unknown> = {}) =>
  POST(new Request('http://localhost/api/classrooms/join', { method: 'POST', body: JSON.stringify({ code: 'ABC234', ...cuerpo }) }))

const cuenta = { id: '10', isGuest: false, displayName: 'Ana Paz' }

beforeEach(() => {
  Object.assign(m, { esMiembro: false, vinoPorElLink: false, altas: 0, disponibles: true, cursos: [{ id: 5, programaId: 40 }], programaDelGrupo: 40, pendientes: [], viewer: null, fallaLaLectura: false })
})

const nombres = async () => (await (await GET(new Request('http://localhost/api/classrooms/join?code=ABC234'))).json()).pendientes

describe('K9, revisión · con el código suelto no se ve ni se usa la invitación por nombre', () => {
  beforeEach(() => {
    m.pendientes = [{ id: 3, nombre: 'Ana Paz' }]
  })

  it('no se listan los nombres que esperan, ni sin cuenta ni con ella', async () => {
    expect(await nombres()).toEqual([])
    m.viewer = cuenta
    expect(await nombres()).toEqual([])
  })

  it.each([{ invitacionId: 3 }, { displayName: 'ana paz' }, { invitacionId: 99 }, {}])('%o contesta el mismo 403 y no suma', async (cuerpo) => {
    for (const viewer of [null, cuenta]) {
      m.viewer = viewer
      const res = await entrar(cuerpo)
      expect(res.status).toBe(403)
      expect(await res.json()).toEqual({ error: CURSO_DEL_INSTITUTO.soloPorElInstituto, soloPorElInstituto: true })
    }
    expect(m.altas).toBe(0)
  })

  it('con el link del curso, todo igual: ve los nombres y puede elegir el suyo', async () => {
    m.viewer = cuenta
    m.vinoPorElLink = true
    expect(await nombres()).toEqual(m.pendientes)
    expect((await entrar({ invitacionId: 3 })).status).toBe(200)
  })

  it('en un grupo que no es del curso, los nombres se siguen listando', async () => {
    m.programaDelGrupo = 41
    expect(await nombres()).toEqual(m.pendientes)
  })
})
