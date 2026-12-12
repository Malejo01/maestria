import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getViewer, leerMateriaPersonal } = vi.hoisted(() => ({ getViewer: vi.fn(), leerMateriaPersonal: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/autodidacta-server', () => ({ leerMateriaPersonal }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/components/autodidacta/materia-inicial', () => ({ MateriaInicialProvider: () => null }))

import { generateMetadata } from './layout'

beforeEach(() => {
  vi.clearAllMocks()
})

describe('LS364 · el título de «Me preparo solo»: el nombre de la materia, solo para su dueño', () => {
  it('con sesión propia y su materia: el nombre', async () => {
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    leerMateriaPersonal.mockResolvedValue({ nombre: 'Biología II' })
    expect(await generateMetadata({ params: Promise.resolve({ id: '7' }) })).toEqual({ title: 'Biología II' })
    expect(leerMateriaPersonal).toHaveBeenCalledWith('u1', 7)
  })

  it('sin sesión, invitado, materia ajena o id inválido: «Mi materia»', async () => {
    getViewer.mockResolvedValue(null)
    expect(await generateMetadata({ params: Promise.resolve({ id: '8' }) })).toEqual({ title: 'Mi materia' })
    getViewer.mockResolvedValue({ id: 'g', isGuest: true })
    expect(await generateMetadata({ params: Promise.resolve({ id: '9' }) })).toEqual({ title: 'Mi materia' })
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    leerMateriaPersonal.mockResolvedValue(null)
    expect(await generateMetadata({ params: Promise.resolve({ id: '10' }) })).toEqual({ title: 'Mi materia' })
    expect(await generateMetadata({ params: Promise.resolve({ id: 'abc' }) })).toEqual({ title: 'Mi materia' })
  })

  it('si la lectura falla: «Mi materia»', async () => {
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    leerMateriaPersonal.mockImplementation(async () => {
      throw new Error('x')
    })
    expect(await generateMetadata({ params: Promise.resolve({ id: '11' }) })).toEqual({ title: 'Mi materia' })
  })
})
