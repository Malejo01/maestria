import { beforeEach, describe, expect, it, vi } from 'vitest'

/** BV5 · El layout de /autodidacta: sin nadie, al ingreso; un invitado, a su instituto; una cuenta, sin cambios. */
const m = vi.hoisted(() => ({ viewer: { actual: null as unknown }, destino: vi.fn(), redirect: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer.actual }))
vi.mock('@/lib/portal-materia-server', () => ({ destinoDelInvitado: m.destino, INGRESO_DE_AUTODIDACTA: '/sign-in?callbackUrl=%2Fautodidacta' }))
vi.mock('next/navigation', () => ({
  redirect: (a: string) => {
    m.redirect(a)
    throw new Error('NEXT_REDIRECT')
  },
}))
vi.mock('@/components/autodidacta/solo-en-la-materia', () => ({ SoloEnLaMateria: () => null }))

import AutodidactaLayout from './layout'

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer.actual = null
  m.destino.mockResolvedValue('/i/instituto-demo')
})

describe('layout de /autodidacta', () => {
  it('sin nadie: al ingreso, con la vuelta a «Mis materias»', async () => {
    await expect(AutodidactaLayout({ children: null })).rejects.toThrow('NEXT_REDIRECT')
    expect(m.redirect).toHaveBeenCalledWith('/sign-in?callbackUrl=%2Fautodidacta')
  })

  it('un invitado: envuelve con el destino de su instituto (la lista exacta lo manda allá)', async () => {
    m.viewer.actual = { id: 'inv-1', isGuest: true }
    const el = (await AutodidactaLayout({ children: null })) as { props: { destino: string } }
    expect(el.props.destino).toBe('/i/instituto-demo')
    expect(m.destino).toHaveBeenCalledWith('inv-1')
  })

  it('un invitado sin materias del portal: a /aulas', async () => {
    m.viewer.actual = { id: 'inv-1', isGuest: true }
    m.destino.mockResolvedValue('/aulas')
    const el = (await AutodidactaLayout({ children: null })) as { props: { destino: string } }
    expect(el.props.destino).toBe('/aulas')
  })

  it('una cuenta: los hijos tal cual, sin consultar nada del portal', async () => {
    m.viewer.actual = { id: 'cuenta-1', isGuest: false }
    const hijo = { tipo: 'hijo' }
    expect(await AutodidactaLayout({ children: hijo as never })).toBe(hijo)
    expect(m.destino).not.toHaveBeenCalled()
    expect(m.redirect).not.toHaveBeenCalled()
  })
})
