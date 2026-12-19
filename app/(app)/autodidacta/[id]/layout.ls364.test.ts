import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getViewer, leerMateriaPersonal } = vi.hoisted(() => ({ getViewer: vi.fn(), leerMateriaPersonal: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/autodidacta-server', () => ({ leerMateriaPersonal }))
// BV5: una cuenta pasa siempre; un invitado solo con una materia del portal (acá se controla con `delPortal`).
const delPortal = vi.hoisted(() => ({ actual: null as { slug: string; nombre: string } | null }))
vi.mock('@/lib/portal-materia-server', () => ({
  viewerParaMateriaDe: async (v: { isGuest: boolean } | null) => (!v ? null : !v.isGuest ? { viewer: v, portal: null } : delPortal.actual ? { viewer: v, portal: delPortal.actual } : null),
}))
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
  delPortal.actual = null
})

describe('LS364 · el título de «Me preparo solo»: el nombre de la materia, solo para su dueño', () => {
  it('con sesión propia y su materia: el nombre', async () => {
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    leerMateriaPersonal.mockResolvedValue({ nombre: 'Biología II' })
    expect(await generateMetadata({ params: Promise.resolve({ id: '7' }) })).toEqual({ title: 'Biología II' })
    expect(leerMateriaPersonal).toHaveBeenCalledWith('u1', 7, expect.any(Date), { invitado: false })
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

  it('su propia materia: se dibuja; una lectura que falla NO es 404 (la pantalla la pide y puede reintentar); sin sesión tampoco', async () => {
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    leerMateriaPersonal.mockResolvedValue({ nombre: 'Biología II' })
    await expect(montar('7')).resolves.toBeTruthy()
    leerMateriaPersonal.mockRejectedValue(new Error('x'))
    await expect(montar('7')).resolves.toBeTruthy()
    getViewer.mockResolvedValue(null)
    await expect(montar('7')).resolves.toBeTruthy()
    expect(notFound).not.toHaveBeenCalled()
  })

  it('BV5 · un invitado con una materia que no es del portal (o ajena, o con el portal apagado): la 404 de siempre', async () => {
    getViewer.mockResolvedValue({ id: 'g', isGuest: true })
    await expect(montar('7')).rejects.toThrow('NEXT_NOT_FOUND')
    expect(leerMateriaPersonal).not.toHaveBeenCalled()
  })

  it('BV5 · un invitado dueño de una materia del portal: la lee como invitado y se dibuja', async () => {
    getViewer.mockResolvedValue({ id: 'g', isGuest: true })
    delPortal.actual = { slug: 'instituto-demo', nombre: 'Instituto Demo' }
    leerMateriaPersonal.mockResolvedValue({ nombre: 'Materia de ejemplo' })
    await expect(montar('7')).resolves.toBeTruthy()
    expect(leerMateriaPersonal).toHaveBeenCalledWith('g', 7, expect.any(Date), { invitado: true })
    expect(await generateMetadata({ params: Promise.resolve({ id: '7' }) })).toEqual({ title: 'Materia de ejemplo' })
  })
})
