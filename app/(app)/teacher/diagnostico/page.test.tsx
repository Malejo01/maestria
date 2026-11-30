import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  getAdminViewer: vi.fn(),
  redirect: vi.fn((destino: string) => {
    throw new Error(`NEXT_REDIRECT:${destino}`)
  }),
}))

vi.mock('@/lib/auth-session', () => ({ getAdminViewer: m.getAdminViewer }))
vi.mock('next/navigation', () => ({ redirect: m.redirect }))
vi.mock('./vista', () => ({ DiagnosticoDelDiezDeAgosto: () => null }))

import DiagnosticoPage from './page'

beforeEach(() => {
  vi.clearAllMocks()
})

describe('/teacher/diagnostico · solo admin (AD1)', () => {
  it('un no admin va a /teacher', async () => {
    m.getAdminViewer.mockResolvedValue(null)
    await expect(DiagnosticoPage()).rejects.toThrow('NEXT_REDIRECT:/teacher')
    expect(m.redirect).toHaveBeenCalledWith('/teacher')
  })

  it('un admin ve la vista y no lo redirige', async () => {
    m.getAdminViewer.mockResolvedValue({ id: 'admin' })
    const vista = await DiagnosticoPage()
    expect(vista).toBeTruthy()
    expect(m.redirect).not.toHaveBeenCalled()
  })
})
