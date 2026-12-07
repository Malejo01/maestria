import { beforeEach, describe, expect, it, vi } from 'vitest'

const redirect = vi.hoisted(() => vi.fn(() => { throw new Error('NEXT_REDIRECT') }))
const getViewer = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ redirect }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/components/alumno/progreso/progreso-por-tema', () => ({ ProgresoPorTema: () => null }))

import Pagina from './page'

describe('AZ2 · /aulas/progreso', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sin viewer vuelve a /aulas', async () => {
    getViewer.mockResolvedValue(null)
    await expect(Pagina()).rejects.toThrow('NEXT_REDIRECT')
    expect(redirect).toHaveBeenCalledWith('/aulas')
  })

  it('con viewer dibuja la pantalla', async () => {
    getViewer.mockResolvedValue({ id: 'guest_1', isGuest: true })
    await expect(Pagina()).resolves.toBeTruthy()
    expect(redirect).not.toHaveBeenCalled()
  })
})
