// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const { getViewer, redirect } = vi.hoisted(() => ({
  getViewer: vi.fn(),
  redirect: vi.fn((destino: string) => {
    throw new Error(`REDIRECT:${destino}`)
  }),
}))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('next/navigation', () => ({ redirect }))

import PrepararPage, { metadata } from './page'

const abrir = async (params: Record<string, string | string[] | undefined> = {}) => render(await PrepararPage({ searchParams: Promise.resolve(params) }))

beforeEach(() => {
  getViewer.mockResolvedValue(null)
  redirect.mockClear()
})
afterEach(cleanup)

describe('/preparar · BI4', () => {
  it('sin código: qué es en 3 líneas, para mayores y «Entrá con Google» que vuelve a /preparar', async () => {
    await abrir()
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByText(/secundaria, terciario o universidad/)).toBeTruthy()
    expect(screen.queryByRole('status')).toBeNull()
    const entrar = screen.getByRole('link', { name: 'Entrá con Google' })
    expect(entrar.getAttribute('href')).toBe('/sign-in?rol=alumno&callbackUrl=%2Fpreparar')
  })

  it('con código: lo muestra normalizado y lo lleva dentro del ingreso', async () => {
    await abrir({ codigo: 'inst-2027' })
    expect(screen.getByRole('status').textContent).toMatch(/INST-2027/)
    expect(screen.getByRole('link', { name: 'Entrá con Google' }).getAttribute('href')).toBe('/sign-in?rol=alumno&callbackUrl=%2Fpreparar%3Fcodigo%3DINST-2027')
  })

  it('un código con basura se ignora: no se muestra ni viaja', async () => {
    await abrir({ codigo: '<script>alert(1)</script>' })
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.getByRole('link', { name: 'Entrá con Google' }).getAttribute('href')).toBe('/sign-in?rol=alumno&callbackUrl=%2Fpreparar')
  })

  it('con sesión de cuenta va directo al programa, con el código', async () => {
    getViewer.mockResolvedValue({ id: 'agus', isGuest: false })
    await expect(abrir({ codigo: 'inst-2027' })).rejects.toThrow('REDIRECT:/autodidacta?codigo=INST-2027')
    await expect(abrir()).rejects.toThrow('REDIRECT:/autodidacta')
  })

  it('un invitado (sin cuenta) ve la entrada, no el programa', async () => {
    getViewer.mockResolvedValue({ id: 'g', isGuest: true })
    await abrir()
    expect(redirect).not.toHaveBeenCalled()
  })

  it('no se indexa', () => {
    expect(metadata.robots).toEqual({ index: false, follow: false })
  })
})
