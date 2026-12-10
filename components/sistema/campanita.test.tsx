// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Campanita } from './campanita'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => '/' }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Campanita · LS46 · área táctil', () => {
  it('el botón mide 44 px también a 390 (size-11, sin size-10)', () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ avisos: [], vistoEl: null, puedeMarcar: false }))))
    render(<Campanita endpoint="/api/x" vacio="Nada" vacioDetalle="Detalle" vacioAccion={{ texto: 'Ir', href: '/' }} />)
    const boton = screen.getByRole('button')
    expect(boton.className).toContain('size-11')
    expect(boton.className).not.toContain('size-10')
  })
})
