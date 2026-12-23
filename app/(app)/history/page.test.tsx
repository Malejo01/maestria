import { beforeEach, describe, expect, it, vi } from 'vitest'

const redirect = vi.hoisted(() => vi.fn(() => { throw new Error('NEXT_REDIRECT') }))
const getViewer = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ redirect }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
const contexto = vi.hoisted(() => vi.fn())
vi.mock('@/lib/contexto-alumno-server', () => ({ calcularContextoAlumno: contexto }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/components/alumno/progreso/progreso-por-tema', () => ({ ProgresoPorTema: () => null }))
const intentoDelAlumno = vi.hoisted(() => vi.fn())
vi.mock('@/lib/intento-del-alumno-server', () => ({ intentoDelAlumno }))
vi.mock('@/components/alumno/progreso/intento-del-invitado', () => ({ IntentoDelInvitado: ({ attempt }: { attempt: { id: number } }) => `intento:${attempt.id}` }))
vi.mock('./historial-cliente', () => ({ default: () => null }))

import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactElement } from 'react'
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

  it('EQB33.1 · el invitado con ?intento= pide el suyo, siempre con su id de sesión', async () => {
    getViewer.mockResolvedValue({ id: 'guest_1', isGuest: true })
    intentoDelAlumno.mockResolvedValue({ attempt: { id: 7 }, answers: [] })
    const el = await Pagina({ searchParams: Promise.resolve({ intento: '7', userId: 'guest_2' }) })
    expect(intentoDelAlumno).toHaveBeenCalledWith('guest_1', 7)
    expect(renderToStaticMarkup(el as ReactElement)).toContain('intento:7')
  })

  it('EQB33.1 · un intento ajeno no muestra nada de él y lo dice', async () => {
    getViewer.mockResolvedValue({ id: 'guest_2', isGuest: true })
    intentoDelAlumno.mockResolvedValue(null)
    const el = renderToStaticMarkup((await Pagina({ searchParams: Promise.resolve({ intento: '7' }) })) as ReactElement)
    expect(el).not.toContain('intento:')
    expect(el).toContain('No pudimos abrir ese intento')
  })

  it('EQB33.1 · un id que no es un número no se consulta', async () => {
    getViewer.mockResolvedValue({ id: 'guest_1', isGuest: true })
    await Pagina({ searchParams: Promise.resolve({ intento: 'abc' }) })
    expect(intentoDelAlumno).not.toHaveBeenCalled()
  })
})
