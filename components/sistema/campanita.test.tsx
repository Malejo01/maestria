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

describe('Campanita · LS481 · el contador para lectores de pantalla no hace ruido', () => {
  const aviso = (n: number) => ({ tipo: 'terminaron', clave: `a${n}`, titulo: `Aviso ${n}`, detalle: 'Detalle', href: '/', fecha: '2026-12-01T10:00:00.000Z', noLeido: true })
  let cuerpo: { avisos: unknown[]; vistoEl: null; puedeMarcar: boolean }

  it('al cargar y en cada vuelta a la pestaña con el mismo número no anuncia nada; un aviso nuevo se anuncia una vez', async () => {
    cuerpo = { avisos: [aviso(1)], vistoEl: null, puedeMarcar: true }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(cuerpo))))
    const { container } = render(<Campanita endpoint="/api/x" vacio="Nada" vacioDetalle="Detalle" vacioAccion={{ texto: 'Ir', href: '/' }} />)
    await act(async () => {})
    const region = container.querySelector('[aria-live="polite"]') as HTMLElement
    const cambios: string[] = []
    new MutationObserver(() => cambios.push(region.textContent ?? '')).observe(region, { childList: true, characterData: true, subtree: true })
    const volver = async () => {
      await act(async () => {
        document.dispatchEvent(new Event('visibilitychange'))
      })
    }
    await volver()
    await volver()
    expect(region.textContent).toBe('')
    expect(cambios).toEqual([])
    cuerpo = { avisos: [aviso(1), aviso(2)], vistoEl: null, puedeMarcar: true }
    await volver()
    await volver()
    expect(region.textContent).toBe(AVISOS.contador(2))
    expect(cambios).toEqual([AVISOS.contador(2)])
  })
})
