import { beforeEach, describe, expect, it, vi } from 'vitest'

/** BV5 · Quién puede usar una materia personal: una cuenta siempre, un invitado solo si es su materia y es del portal. Datos ficticios. */
const m = vi.hoisted(() => ({ sql: vi.fn(), portalDeLaMateria: vi.fn(), portalDisponible: vi.fn(), viewer: { actual: null as unknown } }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer.actual }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDeLaMateria: m.portalDeLaMateria, portalDisponible: m.portalDisponible }))

import { destinoDelInvitado, viewerParaMateria, viewerParaMateriaDe } from './portal-materia-server'

const CUENTA = { id: 'cuenta-1', role: 'ALUMNO' as const, isGuest: false, displayName: 'Ana', email: 'ana@ejemplo.test' }
const INVITADO = { id: 'inv-1', role: null, isGuest: true, displayName: 'Beto', email: null }
const PORTAL = { slug: 'instituto-demo', nombre: 'Instituto Demo' }

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer.actual = null
  m.portalDeLaMateria.mockResolvedValue(PORTAL)
  m.portalDisponible.mockResolvedValue(true)
  m.sql.mockResolvedValue([{ si: 1 }])
})

describe('viewerParaMateriaDe', () => {
  it('sin nadie: null', async () => {
    expect(await viewerParaMateriaDe(null, 7)).toBeNull()
  })

  it('una cuenta pasa siempre, sin portal y sin mirar la base', async () => {
    expect(await viewerParaMateriaDe(CUENTA, 7)).toEqual({ viewer: CUENTA, portal: null })
    expect(m.portalDeLaMateria).not.toHaveBeenCalled()
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('un invitado dueño de una materia del portal pasa, con su instituto', async () => {
    expect(await viewerParaMateriaDe(INVITADO, 7)).toEqual({ viewer: INVITADO, portal: PORTAL })
  })

  it('un invitado con una materia que no es del portal (o con el portal apagado): null', async () => {
    m.portalDeLaMateria.mockResolvedValue(null)
    expect(await viewerParaMateriaDe(INVITADO, 7)).toBeNull()
  })

  it('un invitado con la materia de otra persona: null', async () => {
    m.sql.mockResolvedValue([])
    expect(await viewerParaMateriaDe(INVITADO, 7)).toBeNull()
  })

  it('un invitado con un id que no sirve: null, sin consultar', async () => {
    expect(await viewerParaMateriaDe(INVITADO, Number.NaN)).toBeNull()
    expect(await viewerParaMateriaDe(INVITADO, -3)).toBeNull()
    expect(m.portalDeLaMateria).not.toHaveBeenCalled()
  })

  it('sin las columnas de las migraciones (42703) el invitado no pasa', async () => {
    m.sql.mockRejectedValue(Object.assign(new Error('no existe'), { code: '42703' }))
    expect(await viewerParaMateriaDe(INVITADO, 7)).toBeNull()
  })

  it('viewerParaMateria lee la sesión del pedido', async () => {
    m.viewer.actual = INVITADO
    expect(await viewerParaMateria(7)).toEqual({ viewer: INVITADO, portal: PORTAL })
    m.viewer.actual = null
    expect(await viewerParaMateria(7)).toBeNull()
  })
})

describe('destinoDelInvitado', () => {
  it('la portada del instituto de su materia más reciente', async () => {
    m.sql.mockResolvedValue([{ slug: 'instituto-demo' }])
    expect(await destinoDelInvitado('inv-1')).toBe('/i/instituto-demo')
  })

  it('sin portal prendido, sin materias del portal o sin migración: /aulas', async () => {
    m.sql.mockResolvedValue([])
    expect(await destinoDelInvitado('inv-1')).toBe('/aulas')
    m.sql.mockRejectedValue(Object.assign(new Error('no existe'), { code: '42P01' }))
    expect(await destinoDelInvitado('inv-1')).toBe('/aulas')
    m.portalDisponible.mockResolvedValue(false)
    m.sql.mockClear()
    expect(await destinoDelInvitado('inv-1')).toBe('/aulas')
    expect(m.sql).not.toHaveBeenCalled()
  })
})
