// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { InvitarDocente } from './invitar-docente'
import { INSTITUCION } from '@/lib/textos'

const T = INSTITUCION.invitar

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('InvitarDocente · LS118b · la región viva existe antes del link', () => {
  it('la región `aria-live` está desde el primer render, vacía, y el link entra en ese mismo nodo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ token: 'abc', venceEl: '2026-12-20T12:00:00.000Z' }), { status: 200 })))
    const { container } = render(<InvitarDocente />)
    const region = container.querySelector('[aria-live="polite"]') as HTMLElement
    expect(region).toBeTruthy()
    expect(region.textContent).toBe('')
    fireEvent.click(screen.getByRole('button', { name: T.boton }))
    expect(await screen.findByText(T.listo)).toBeTruthy()
    expect(container.querySelector('[aria-live="polite"]')).toBe(region)
    expect(region.textContent).toContain(T.listo)
  })
})
