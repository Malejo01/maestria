import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L63 (§35) · La alumna de una docente particular no está en un «grupo» para ella: el muro no lo nombra. */
const m = vi.hoisted(() => ({ modalidad: null as string | null, viewer: null as unknown }))

vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (strings: TemplateStringsArray) =>
    strings.join('?').includes('c.join_code =') ? [{ id: 2, name: 'Alumna', status: 'open', teacher_id: 'irina', teacher_program_id: 7 }] : [],
  ),
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn(async () => m.viewer) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn(), captureGuestJoinCapReached: vi.fn() }))
vi.mock('@/lib/vista-del-grupo-server', () => ({ pendientesSinRomper: vi.fn(async () => []), vistaDelGrupo: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ motivoSinLugarEnElGrupo: vi.fn(async () => 'sin_lugar') }))
vi.mock('@/lib/modalidad-server', () => ({ leerModalidad: vi.fn(async () => m.modalidad) }))

import { POST } from './route'
import { MENSAJE_GRUPO_SIN_LUGAR } from '@/lib/planes'
import { MURO_PARTICULAR } from '@/lib/textos'

const pedir = async () => {
  const res = await POST(new Request('http://localhost/api/classrooms/join', { method: 'POST', body: JSON.stringify({ code: 'ABC234', displayName: 'Alumna' }) }))
  return { status: res.status, error: (await res.json()).error as string }
}
const CUENTA = { id: '1077', role: 'ALUMNO', isGuest: false, displayName: 'Alumna', email: null }

beforeEach(() => {
  m.modalidad = null
  m.viewer = CUENTA
})

describe.each([
  ['con cuenta', CUENTA],
  ['sin cuenta', null],
])('POST /api/classrooms/join sin lugar · %s', (_c, viewer) => {
  it('particular: no dice «grupo»', async () => {
    m.viewer = viewer
    m.modalidad = 'particular'
    expect(await pedir()).toEqual({ status: 402, error: MURO_PARTICULAR.sinLugar })
    expect(MURO_PARTICULAR.sinLugar).not.toMatch(/grupo/i)
  })

  it.each([['curso'], [null]])('%s: el de siempre', async (modalidad) => {
    m.viewer = viewer
    m.modalidad = modalidad
    expect(await pedir()).toEqual({ status: 402, error: MENSAJE_GRUPO_SIN_LUGAR })
  })
})
