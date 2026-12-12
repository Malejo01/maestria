// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AVISOS } from '@/lib/textos'
import { Campanita } from './campanita'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => '/' }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Campanita · LS46 · área táctil', () => {
  it('el botón mide 44 px también a 390 (size-11, sin size-10)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ avisos: [], vistoEl: null, puedeMarcar: false }))))
    await act(async () => {
      render(<Campanita endpoint="/api/x" vacio="Nada" vacioDetalle="Detalle" vacioAccion={{ texto: 'Ir', href: '/' }} />) // LS136b: el montaje lee por la red; que termine dentro de act
    })
    const boton = screen.getByRole('button')
    expect(boton.className).toContain('size-11')
    expect(boton.className).not.toContain('size-10')
  })
})

describe('Campanita · LS60 · el panel abierto tiene nombre', () => {
  it('el diálogo se llama «Avisos» (aria-dialog-name), por su título visible', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ avisos: [], vistoEl: null, puedeMarcar: false }))))
    render(<Campanita endpoint="/api/x" vacio="Nada" vacioDetalle="Detalle" vacioAccion={{ texto: 'Ir', href: '/' }} />)
    await userEvent.click(screen.getByRole('button'))
    const panel = await screen.findByRole('dialog', { name: AVISOS.titulo })
    const titulo = panel.querySelector(`[id="${panel.getAttribute('aria-labelledby')}"]`)
    expect(titulo?.textContent).toBe(AVISOS.titulo)
    // LS451: sin texto que lo describa, y dicho a propósito: Radix no pone un aria-describedby colgado de la nada.
    expect(panel.hasAttribute('aria-describedby')).toBe(false)
  })
})
