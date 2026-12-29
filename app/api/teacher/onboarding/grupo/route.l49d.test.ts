import { describe, expect, it, vi } from 'vitest'

/** L49-d (C597) · El GET manda también el cuerpo del 402, para la pantalla de límite dentro de «Mandar». */
const CUERPO = { error: 'Tu plan venció.', plan: { motivo: 'vencido' } }
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'doc', email: 'd@x.invalid' }) }))
vi.mock('@/lib/planes-server', () => ({
  resumenDelPlan: vi.fn(),
  bloqueoParaGenerar: async () => new Response(JSON.stringify(CUERPO), { status: 402 }),
  bloqueoParaCrearGrupo: vi.fn(),
}))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => false, cursosDeLaDocente: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { GET } from './route'

describe('GET /api/teacher/onboarding/grupo con el plan frenado', () => {
  it('devuelve el texto y el límite', async () => {
    const res = await GET(new Request('https://ejemplo.test/x?teacherProgramId=3'))
    expect(await res.json()).toEqual({ cursoDelInstituto: false, bloqueo: CUERPO.error, limite: CUERPO })
  })
})
