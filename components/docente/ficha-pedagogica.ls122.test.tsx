// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { FichaPedagogica } from './ficha-pedagogica'
import { FICHA_VACIA } from '@/lib/fichas'
import { FICHA_PEDAGOGICA as T } from '@/lib/textos'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('LS122 · FichaPedagogica: el estado del guardado se anuncia en una región que ya estaba', () => {
  it('la región viva existe antes del texto y el texto entra en el mismo nodo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 })))
    const { container } = render(<FichaPedagogica url="/api/teacher/fichas?alumno=u1" nombreInicial="Ana" inicial={FICHA_VACIA} materias={[]} />)
    const region = container.querySelector('[data-estado-del-guardado]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    // jsdom no aplica CSS: la clase es lo único que distingue «se oculta sin salir del árbol» de `empty:hidden`.
    expect(region.className).toContain('empty:sr-only')
    expect(region.className).not.toContain('empty:hidden')
    expect(region.textContent).toBe('')
    fireEvent.click(screen.getByRole('button', { name: T.guardar }))
    await waitFor(() => expect(region.textContent).toBe(T.guardado))
    expect(container.querySelector('[data-estado-del-guardado]')).toBe(region)
  })

  it('sin nombre: el aviso entra en la misma región', () => {
    const { container } = render(<FichaPedagogica url="/x" nombreInicial="" inicial={FICHA_VACIA} materias={[]} />)
    const region = container.querySelector('[data-estado-del-guardado]') as HTMLElement
    fireEvent.click(screen.getByRole('button', { name: T.guardar }))
    expect(region.textContent).toBe(T.sinNombre)
  })
})
