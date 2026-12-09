import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ getViewer: vi.fn() }))

vi.mock('@/lib/auth-session', () => ({ getViewer: m.getViewer }))
vi.mock('@/lib/subjects', () => ({ resolveSubjectMetaBatch: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => []) }))

import { GET as subjectsMeta } from '@/app/api/subjects/meta/route'
import { GET as perfil } from '@/app/api/user/profile/route'
import { GET as historial } from '@/app/api/quiz/history/route'
import { GET as tips } from '@/app/api/user/tips/route'

const cuenta = { id: 'u1', role: 'ALUMNO', isGuest: false, displayName: 'Ana', email: 'a@x.com' }
const invitado = { ...cuenta, id: 'g1', isGuest: true, email: null }

describe('LS19: rutas que solo admiten cuentas usan getViewer y rechazan invitados', () => {
  beforeEach(() => m.getViewer.mockReset())

  const rutas = [
    ['subjects/meta', () => subjectsMeta(new Request('http://x/api/subjects/meta'))],
    ['user/profile', () => perfil()],
    ['quiz/history', () => historial(new Request('http://x/api/quiz/history') as never)],
  ] as const

  for (const [nombre, llamar] of rutas) {
    it(`${nombre}: sin sesión -> 401`, async () => {
      m.getViewer.mockResolvedValue(null)
      expect((await llamar()).status).toBe(401)
    })
    it(`${nombre}: invitado -> 401 (igual que antes)`, async () => {
      m.getViewer.mockResolvedValue(invitado)
      expect((await llamar()).status).toBe(401)
    })
  }

  it('subjects/meta: con cuenta pasa', async () => {
    m.getViewer.mockResolvedValue(cuenta)
    const res = await subjectsMeta(new Request('http://x/api/subjects/meta'))
    expect(res.status).toBe(200)
  })

  it('user/tips: un invitado sigue viendo la lista vacía', async () => {
    m.getViewer.mockResolvedValue(invitado)
    const res = await tips()
    expect(await res.json()).toEqual({ tips: [] })
  })
})
