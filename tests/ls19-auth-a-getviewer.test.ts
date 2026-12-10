import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ getViewer: vi.fn() }))

vi.mock('@/lib/auth-session', () => ({ getViewer: m.getViewer }))
vi.mock('@/lib/subjects', () => ({ resolveSubjectMetaBatch: vi.fn() }))
const sqlMock = vi.hoisted(() => vi.fn(async () => []))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { GET as subjectsMeta } from '@/app/api/subjects/meta/route'
import { GET as perfil } from '@/app/api/user/profile/route'
import { GET as historial } from '@/app/api/quiz/history/route'
import { GET as tips, POST as tipsPost } from '@/app/api/user/tips/route'
import { GET as intento } from '@/app/api/quiz/attempt/[id]/route'
import { POST as parsePrograma } from '@/app/api/curriculum/parse-program/route'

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
  it('user/tips POST: un invitado no toca la base y recibe el eco', async () => {
    m.getViewer.mockResolvedValue(invitado)
    sqlMock.mockClear()
    const req = new Request('http://x', { method: 'POST', body: JSON.stringify({ subject: 'Mate', topicName: 'Fracciones', tip: 'Repasá' }) })
    const body = await (await tipsPost(req)).json()
    expect(sqlMock).not.toHaveBeenCalled()
    expect(body.tip).toMatchObject({ subject: 'Mate', topicName: 'Fracciones', tip: 'Repasá' })
  })

  it('quiz/attempt/[id]: un invitado recibe 401', async () => {
    m.getViewer.mockResolvedValue(invitado)
    const res = await intento(new Request('http://x'), { params: Promise.resolve({ id: '1' }) })
    expect(res.status).toBe(401)
  })

  it('curriculum/parse-program: un invitado recibe 401', async () => {
    m.getViewer.mockResolvedValue(invitado)
    const res = await parsePrograma(new Request('http://x', { method: 'POST' }))
    expect(res.status).toBe(401)
  })
})
