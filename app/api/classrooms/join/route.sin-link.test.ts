import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQB28.2 (N4) · El rechazo dice «completo» solo si el curso llegó al tope. */
const lectura = vi.hoisted(() => ({ porGrupo: new Map<number, number>(), falla: false }))

vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (strings: TemplateStringsArray) =>
    strings.join('?').includes('c.join_code =') ? [{ id: 2, name: '3.º B', status: 'open', teacher_id: 'irina', teacher_program_id: 7 }] : [],
  ),
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn(async () => ({ id: '1077', role: 'ALUMNO', isGuest: false, displayName: 'Alumna', email: null })) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn(), captureGuestJoinCapReached: vi.fn() }))
vi.mock('@/lib/vista-del-grupo-server', () => ({ pendientesSinRomper: vi.fn(async () => []), vistaDelGrupo: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ motivoSinLugarEnElGrupo: vi.fn(async () => 'curso_completo') }))
vi.mock('@/lib/alumnos-docente-server', () => ({
  lugaresDelDocente: vi.fn(async () => {
    if (lectura.falla) throw new Error('x')
    return { porGrupo: lectura.porGrupo }
  }),
}))

import { POST } from './route'
import { MENSAJE_CURSO_COMPLETO } from '@/lib/planes'
import { CURSO_POR_LINK } from '@/lib/textos'

const pedir = async () => {
  const res = await POST(new Request('http://localhost/api/classrooms/join', { method: 'POST', body: JSON.stringify({ code: 'ABC234', displayName: 'Alumna' }) }))
  return { status: res.status, error: (await res.json()).error }
}

beforeEach(() => {
  lectura.porGrupo = new Map()
  lectura.falla = false
})

describe('POST /api/classrooms/join · el mensaje del rechazo', () => {
  it('curso que no recibe (no está lleno): lo dice así', async () => {
    expect(await pedir()).toEqual({ status: 402, error: CURSO_POR_LINK.alumnoSinLink })
  })

  it('curso con 35: completo, como antes', async () => {
    lectura.porGrupo = new Map([[2, 35]])
    expect(await pedir()).toEqual({ status: 402, error: MENSAJE_CURSO_COMPLETO })
  })

  it('si no se puede contar, el mensaje de antes', async () => {
    lectura.falla = true
    expect(await pedir()).toEqual({ status: 402, error: MENSAJE_CURSO_COMPLETO })
  })
})
