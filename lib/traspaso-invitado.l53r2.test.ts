// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { moverBorradoresDelInvitado } from './traspaso-invitado'
import { pedirJson } from './pedir-json'

/** L53-r2 · El mapeo de materias y los errores que traen borradores. */
vi.mock('@/lib/viewer-cliente', () => ({ olvidarViewer: vi.fn() }))
const clave = (quien: string, n: number) => `maestria:borrador:${quien}:materia-${n}`
const borrador = (n: number) => JSON.stringify({ id: `materia-${n}`, actualizadoEl: '2026-12-29T10:00:00Z', config: { subject: `autodidacta-${n}`, autodidacta: { programId: n } } })
beforeEach(() => window.localStorage.clear())

describe('L53-r2', () => {
  it('con `materias`, el borrador queda bajo la materia de la cuenta, con su id', () => {
    window.localStorage.setItem(clave('guest_a', 12), borrador(12))
    moverBorradoresDelInvitado({ claimed: true, borradores: { de: ['guest_a'], a: 'c1', materias: { '12': 7 } } })
    const b = JSON.parse(window.localStorage.getItem(clave('c1', 7)) as string)
    expect([b.id, b.config.subject, b.config.autodidacta.programId]).toEqual(['materia-7', 'autodidacta-7', 7])
    expect(window.localStorage.getItem(clave('c1', 12))).toBeNull()
  })

  it('una respuesta de error que trae borradores también los mueve', async () => {
    window.localStorage.setItem(clave('guest_a', 7), borrador(7))
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'lleno', borradores: { de: ['guest_a'], a: 'c1' } }), { status: 409 })))
    const res = await pedirJson('/api/i/x/cursos', { method: 'POST' })
    moverBorradoresDelInvitado(res)
    expect(window.localStorage.getItem(clave('c1', 7))).not.toBeNull()
    vi.unstubAllGlobals()
  })
})
