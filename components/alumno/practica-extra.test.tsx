// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PRACTICA_EXTRA as T } from '@/lib/textos'

vi.mock('@/lib/store', () => ({ useAppStore: (sel: (s: unknown) => unknown) => sel({ setActiveView: vi.fn(), startQuiz: vi.fn() }) }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))

import { PracticaExtra } from './practica-extra'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('LS118 · PracticaExtra: el tope se anuncia en una región que ya estaba', () => {
  it('LS118a2 · si el tope viene en la primera lectura, la región ya existía (vacía, mientras carga) y el texto entra en el mismo nodo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ disponible: false, restantes: 0, motivo: 'tope' }), { status: 200 })))
    render(<PracticaExtra asignacionId={5} />)
    // Primer render, todavía cargando: la región está, vacía, y no hay nada más a la vista.
    const region = document.querySelector('[data-anuncio]') as HTMLElement
    expect(region, 'la región existe desde el primer render').not.toBeNull()
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
    expect(screen.queryByRole('button')).toBeNull()
    await waitFor(() => expect(region.textContent).toBe(T.tope))
    expect(document.querySelector('[data-anuncio]')).toBe(region)
    expect(screen.queryByRole('button')).toBeNull()
  })


  it('la región viva existe antes del aviso y el texto entra en el mismo nodo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) =>
        init?.method === 'POST'
          ? new Response(JSON.stringify({ error: T.tope }), { status: 429 })
          : new Response(JSON.stringify({ disponible: true, restantes: 1, motivo: null }), { status: 200 }),
      ),
    )
    render(<PracticaExtra asignacionId={5} />)
    const boton = await screen.findByRole('button', { name: T.boton })
    const region = document.querySelector('[data-anuncio]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
    fireEvent.click(boton)
    await waitFor(() => expect(region.textContent).toBe(T.tope))
    expect(document.querySelector('[data-anuncio]')).toBe(region)
  })
})
