// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { TarjetaDeGrupo } from './tarjeta-de-grupo'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const grupo = { id: 4, name: '3.º B', join_code: 'ABC234', member_count: 2, assignment_count: 1 }

describe.each([false, true])('EQB22.2 · el link de la tarjeta (particular: %s) no depende de window al hidratar', (particular) => {
  const elemento = <TarjetaDeGrupo grupo={grupo} materia="Matemática" ocupado={false} alCerrar={() => {}} particular={particular} />

  it('mismo HTML con y sin window, y la fila del link queda oculta sin el dominio', () => {
    const conWindow = renderToString(elemento)
    const origen = window.location.origin
    vi.stubGlobal('window', undefined)
    expect(renderToString(elemento)).toBe(conWindow)
    vi.unstubAllGlobals()
    expect(conWindow).not.toContain(origen)
    const caja = document.createElement('div')
    caja.innerHTML = conWindow
    expect(caja.querySelector('code')!.closest('.invisible')).toBeTruthy()
  })

  it('ya montado, lleva el dominio y se ve', async () => {
    // L59 (K9): se ve recién cuando se sabe que el grupo no es de un curso del instituto.
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ codigos: [] }))))
    render(<ul>{elemento}</ul>)
    const link = screen.getByText(`${window.location.origin}/aula/ABC234`)
    await waitFor(() => expect(link.closest('.invisible')).toBeNull())
  })
})
