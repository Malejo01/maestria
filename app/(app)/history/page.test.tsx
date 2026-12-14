import { beforeEach, describe, expect, it, vi } from 'vitest'

const redirect = vi.hoisted(() => vi.fn(() => { throw new Error('NEXT_REDIRECT') }))
const getViewer = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ redirect }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
const contexto = vi.hoisted(() => vi.fn())
vi.mock('@/lib/contexto-alumno-server', () => ({ calcularContextoAlumno: contexto }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/components/alumno/progreso/progreso-por-tema', () => ({ ProgresoPorTema: () => null }))
vi.mock('./historial-cliente', () => ({ default: () => null }))

import Pagina from './page'
import HistorialCliente from './historial-cliente'

describe('BE2 · /history, la única «Mi progreso»', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sin identidad va al ingreso y vuelve acá', async () => {
    getViewer.mockResolvedValue(null)
    await expect(Pagina({})).rejects.toThrow('NEXT_REDIRECT')
    expect(redirect).toHaveBeenCalledWith('/sign-in?callbackUrl=%2Fhistory')
  })

  it('sin identidad conserva la query al volver', async () => {
    getViewer.mockResolvedValue(null)
    await expect(Pagina({ searchParams: Promise.resolve({ tab: 'reforzar' }) })).rejects.toThrow('NEXT_REDIRECT')
    expect(redirect).toHaveBeenCalledWith('/sign-in?callbackUrl=%2Fhistory%3Ftab%3Dreforzar')
  })

  it('con cuenta dibuja el historial completo', async () => {
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    const el = (await Pagina({})) as { type: unknown }
    expect(el.type).toBe(HistorialCliente)
    expect(redirect).not.toHaveBeenCalled()
  })

  it('BK7 · con solo materias para el examen, lo avisa al historial', async () => {
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    contexto.mockResolvedValue('materias')
    const el = (await Pagina({})) as { props: { soloMaterias: boolean } }
    expect(el.props.soloMaterias).toBe(true)
    contexto.mockResolvedValue('grupos')
    expect(((await Pagina({})) as { props: { soloMaterias: boolean } }).props.soloMaterias).toBe(false)
  })

  it('el invitado ve «Por tema», no el historial', async () => {
    getViewer.mockResolvedValue({ id: 'guest_1', isGuest: true })
    const el = (await Pagina({})) as { type: unknown }
    expect(el.type).not.toBe(HistorialCliente)
    expect(redirect).not.toHaveBeenCalled()
  })
})
