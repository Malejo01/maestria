// @vitest-environment jsdom
/**
 * L55 · C668 — La cuenta sin rol se suma: el servidor ya la dejó como alumna, pero el rol viaja cacheado en la sesión.
 * Se refresca ANTES de ir a la materia; si no, ahí sale «¿Cómo entrás?».
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const m = vi.hoisted(() => ({ pedirJson: vi.fn(), push: vi.fn(), update: vi.fn(), sesion: { actual: null as unknown } }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson: m.pedirJson }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: m.push }) }))
vi.mock('next-auth/react', () => ({ signIn: vi.fn(), getProviders: async () => ({ google: {} }), useSession: () => ({ data: m.sesion.actual, status: 'authenticated', update: m.update }) }))

import { SumarseAlCurso } from './sumarse-al-curso'

const montar = () => render(<SumarseAlCurso slug="demo" token={'a'.repeat(43)} curso="Análisis I" docente="Ana Docente" instituto="Instituto Demo" estado="con_cuenta" />)
const sumarme = () => userEvent.click(screen.getByRole('button', { name: 'Sumarme' }))

beforeEach(() => {
  vi.clearAllMocks()
  m.pedirJson.mockResolvedValue({ data: { materiaId: 70 } })
  m.update.mockResolvedValue(null)
})
afterEach(cleanup)

describe('C668 · la sesión sin rol, después de sumarse', () => {
  it('refresca el JWT y recién después va a la materia', async () => {
    m.sesion.actual = { user: { id: 'alu-1', role: null, isOnboarded: false } }
    montar()
    await sumarme()
    await vi.waitFor(() => expect(m.push).toHaveBeenCalledWith('/autodidacta/70'))
    expect(m.update).toHaveBeenCalledWith({})
    expect(m.update.mock.invocationCallOrder[0]).toBeLessThan(m.push.mock.invocationCallOrder[0])
  })

  it('una cuenta con rol no refresca nada', async () => {
    m.sesion.actual = { user: { id: 'doc-1', role: 'DOCENTE', isOnboarded: true } }
    montar()
    await sumarme()
    await vi.waitFor(() => expect(m.push).toHaveBeenCalledWith('/autodidacta/70'))
    expect(m.update).not.toHaveBeenCalled()
  })

  const yaEsta = () => render(<SumarseAlCurso slug="demo" token={'a'.repeat(43)} curso="Análisis I" docente="Ana Docente" instituto="Instituto Demo" estado="ya_esta" materiaId={70} />)
  const irAMiMateria = () => userEvent.click(screen.getByRole('link', { name: 'Ir a mi materia' }))

  it('«ya estás» sin rol: «Ir a mi materia» avisa al servidor (sin mover nada de invitada), refresca y va', async () => {
    m.sesion.actual = { user: { id: 'alu-1', role: null, isOnboarded: false } }
    yaEsta()
    await irAMiMateria()
    await vi.waitFor(() => expect(m.push).toHaveBeenCalledWith('/autodidacta/70'))
    const [url, init] = m.pedirJson.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/i/demo/cursos')
    expect(JSON.parse(init.body as string)).toEqual({ token: 'a'.repeat(43), traspaso: 'no' })
    expect(m.update).toHaveBeenCalledWith({})
    expect(m.update.mock.invocationCallOrder[0]).toBeLessThan(m.push.mock.invocationCallOrder[0])
  })

  it('«ya estás» sin rol: mientras guarda dice «Abriendo tu materia…», en una región viva que ya estaba, y el link queda ocupado', async () => {
    m.sesion.actual = { user: { id: 'alu-1', role: null, isOnboarded: false } }
    m.pedirJson.mockReturnValue(new Promise(() => {}))
    yaEsta()
    const region = screen.getByRole('status')
    expect(region.textContent).toBe('')
    expect(screen.getByRole('link', { name: 'Ir a mi materia' }).getAttribute('aria-busy')).toBeNull()
    await irAMiMateria()
    expect(region.textContent).toBe('Abriendo tu materia…')
    expect(screen.getByRole('link', { name: 'Ir a mi materia' }).getAttribute('aria-busy')).toBe('true')
  })

  it('«ya estás» con rol: es un link común, sin pedidos', async () => {
    m.sesion.actual = { user: { id: 'alu-1', role: 'ALUMNO', isOnboarded: true } }
    yaEsta()
    await irAMiMateria()
    expect(m.pedirJson).not.toHaveBeenCalled()
    expect(m.update).not.toHaveBeenCalled()
  })

  it('si el refresco falla, va igual a la materia', async () => {
    m.sesion.actual = { user: { id: 'alu-1', role: null, isOnboarded: false } }
    m.update.mockRejectedValue(new Error('sin red'))
    montar()
    await sumarme()
    await vi.waitFor(() => expect(m.push).toHaveBeenCalledWith('/autodidacta/70'))
  })
})
