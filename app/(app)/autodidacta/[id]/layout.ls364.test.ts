import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getViewer, leerMateriaPersonal } = vi.hoisted(() => ({ getViewer: vi.fn(), leerMateriaPersonal: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/autodidacta-server', () => ({ leerMateriaPersonal }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
const { notFound } = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))
vi.mock('next/navigation', () => ({ notFound }))
vi.mock('@/components/autodidacta/materia-inicial', () => ({ MateriaInicialProvider: () => null }))

import MateriaLayout, { generateMetadata } from './layout'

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

describe('LS458 · la materia que no existe o es de otra persona es la 404', () => {
  const montar = (id: string) => MateriaLayout({ children: null, params: Promise.resolve({ id }) })

  it('inexistente, ajena (la lectura da null) o con el id mal formado: notFound(), igual en los tres casos', async () => {
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    leerMateriaPersonal.mockResolvedValue(null)
    await expect(montar('999')).rejects.toThrow('NEXT_NOT_FOUND')
    for (const malo of ['abc', '1.5', '-3', '0', '99999999999']) await expect(montar(malo)).rejects.toThrow('NEXT_NOT_FOUND')
    expect(notFound).toHaveBeenCalledTimes(6)
  })

  it('su propia materia: se dibuja; una lectura que falla NO es 404 (la pantalla la pide y puede reintentar); invitado o sin sesión tampoco', async () => {
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    leerMateriaPersonal.mockResolvedValue({ nombre: 'Biología II' })
    await expect(montar('7')).resolves.toBeTruthy()
    leerMateriaPersonal.mockRejectedValue(new Error('x'))
    await expect(montar('7')).resolves.toBeTruthy()
    getViewer.mockResolvedValue({ id: 'g', isGuest: true })
    await expect(montar('7')).resolves.toBeTruthy()
    getViewer.mockResolvedValue(null)
    await expect(montar('7')).resolves.toBeTruthy()
    expect(notFound).not.toHaveBeenCalled()
  })
})
