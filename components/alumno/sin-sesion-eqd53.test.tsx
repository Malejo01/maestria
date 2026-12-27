// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
import { MisAulas } from './mis-aulas'
import { ProgresoPorTema } from './progreso/progreso-por-tema'
import { Campanita } from '@/components/sistema/campanita'
import { recordarQueHayAlguien } from '@/lib/sesion-vencida'
import { MIS_TAREAS_ALUMNO as T, SESION_VENCIDA } from '@/lib/textos'
import { GET as progreso } from '@/app/api/student/progreso/route'
import { GET as avisos } from '@/app/api/avisos/route'

vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn(async () => null), getSession: vi.fn(async () => null) }))
vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => []) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

afterEach(async () => {
  cleanup()
  recordarQueHayAlguien(false)
  await new Promise<void>((r) => setTimeout(r, 0))
  vi.unstubAllGlobals()
})

const responder = (cuerpo: unknown, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(cuerpo), { status })))

describe('EQD5.3 · con la sesión vencida no se inventa que no hay nada', () => {
  it.each([
    ['progreso', progreso],
    ['avisos', avisos],
  ])('%s sin nadie dice sesión vencida', async (_n, GET) => {
    const res = await GET()
    expect(res.status).toBe(401)
    expect((await res.json()).codigo).toBe('sesion_vencida')
  })

  it('Mis tareas: dice que no pudo leer los grupos y no ofrece sumarse', async () => {
    recordarQueHayAlguien()
    responder({ classrooms: [] })
    render(<MisAulas />)
    await screen.findByText(SESION_VENCIDA.sinGrupos)
    expect(screen.queryByText(T.sinGrupo.titulo)).toBeNull()
    expect(document.getElementById('join-code')).toBeNull()
  })

  it('Mis tareas: a una visita le sigue mostrando el vacío de siempre', async () => {
    responder({ classrooms: [] })
    render(<MisAulas />)
    await screen.findByText(T.sinGrupo.titulo)
    expect(screen.queryByText(SESION_VENCIDA.sinGrupos)).toBeNull()
  })

  it('Mi progreso', async () => {
    responder({ error: 'sesion_vencida', codigo: 'sesion_vencida' }, 401)
    render(<ProgresoPorTema invitado />)
    await screen.findByText(SESION_VENCIDA.sinProgreso)
  })

  it('la campanita', async () => {
    responder({ error: 'sesion_vencida', codigo: 'sesion_vencida' }, 401)
    render(<Campanita endpoint="/api/avisos" vacio="Sin avisos" vacioDetalle="Nada" />)
    fireEvent.click(screen.getByRole('button'))
    await screen.findByText(SESION_VENCIDA.sinAvisos)
    expect(screen.queryByText('Sin avisos')).toBeNull()
  })
})
