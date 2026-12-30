// @vitest-environment jsdom
/** ux67 · Con rol=alumno y viniendo de /preparar no hay pantalla de un solo «Seguir»: se guarda y se va al formulario. */
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ replace: vi.fn(), cuerpos: [] as unknown[] }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: m.replace, refresh: vi.fn(), push: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ getSession: async () => null }))
vi.mock('@/hooks/use-refrescar-sesion', () => ({ useRefrescarSesion: () => async () => {} }))

import { Bienvenida } from './bienvenida'

beforeEach(() => {
  m.cuerpos.length = 0
  localStorage.setItem('maestria:viene-de-preparar', String(Date.now() + 100000))
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'PATCH') m.cuerpos.push(JSON.parse(String(init.body)))
    return { ok: true, status: 200, json: async () => ({ id: 'u-1' }) }
  }))
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
  m.replace.mockReset()
  vi.unstubAllGlobals()
})

describe('ux67 · de /preparar al formulario', () => {
  it('con rol alumno: sin tocar nada, guarda el rol y va a /autodidacta', async () => {
    localStorage.setItem('maestria-rol-elegido', 'alumno')
    render(<Bienvenida />)
    await waitFor(() => expect(m.replace).toHaveBeenCalledWith('/autodidacta'))
    expect(m.cuerpos).toEqual([{ role: 'ALUMNO' }])
    expect(screen.queryByRole('button', { name: 'Seguir' })).toBeNull()
  })
  it('sin rol elegido queda como estaba: la pantalla con «Seguir», sin guardar solo', async () => {
    render(<Bienvenida />)
    expect(await screen.findByRole('button', { name: 'Seguir' })).toBeTruthy()
    expect(m.cuerpos).toEqual([])
  })
})
