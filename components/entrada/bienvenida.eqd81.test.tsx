// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Bienvenida } from './bienvenida'
import { ONBOARDING_ALUMNO as A } from '@/lib/textos'

/** EQD8.1 · El invitado que crea su cuenta: primero el traspaso, después los grupos; no se le pide un código. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }))
vi.mock('next-auth/react', () => ({ getSession: vi.fn(async () => null) }))
vi.mock('@/hooks/use-refrescar-sesion', () => ({ useRefrescarSesion: () => async () => {} }))

let pedidos: { url: string; body: unknown }[]
function servidor(claim: () => Response) {
  let traspasado = false
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    pedidos.push({ url, body: init?.body })
    if (url === '/api/student/guest/claim') {
      const r = claim()
      traspasado = r.ok && ((await r.clone().json()) as { movedMemberships?: number }).movedMemberships === 1
      return r
    }
    if (url === '/api/student/classrooms') return Response.json({ classrooms: traspasado ? [{ id: 1 }] : [] })
    return Response.json({})
  }))
}
const llegar = async (titulo: string) => {
  window.history.replaceState(null, '', '/?paso=alumno-2')
  render(<Bienvenida />)
  await screen.findByRole('heading', { name: titulo })
}
beforeEach(() => {
  pedidos = []
  localStorage.clear()
})
afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
})

describe('el traspaso en la bienvenida', () => {
  it('corre antes de mirar los grupos, una vez y sin confirmar, y lo dice', async () => {
    servidor(() => Response.json({ claimed: true, movedAttempts: 2, movedMemberships: 1 }))
    await llegar(A.grupo.yaEstas.titulo)
    expect(pedidos.map((p) => p.url)).toEqual(['/api/student/guest/claim', '/api/student/classrooms'])
    expect(pedidos[0].body).toBeUndefined()
    expect(screen.getAllByText(A.traspasado)).toHaveLength(2)
  })

  it.each([
    ['pregunta «¿es tuya?»', () => Response.json({ claimed: false, reason: 'preguntar' }, { status: 409 })],
    ['falla', () => Response.json({ error: 'x' }, { status: 500 })],
    ['nunca fue invitada', () => Response.json({ claimed: false, reason: 'sin_invitado' })],
    ['el invitado no tenía nada', () => Response.json({ claimed: true, movedAttempts: 0, movedMemberships: 0 })],
  ])('si %s, sigue como siempre y no dice que las notas están', async (_caso, claim) => {
    servidor(claim)
    await llegar(A.grupo.titulo)
    expect(document.body.textContent).not.toContain(A.traspasado)
  })
})
