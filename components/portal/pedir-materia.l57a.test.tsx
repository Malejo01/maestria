// @vitest-environment jsdom
/**
 * L57 · C682 — Sin el aviso por mail no se pide el email: el servidor lo descartaba. Con aviso, como estaba.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { PedirMateria } from './pedir-materia'
import { PEDIR_MATERIA as T } from '@/lib/textos'

const montar = (conAviso: boolean) =>
  render(<PedirMateria slug="instituto-demo" instituto="Instituto Demo" carreras={[]} anioInicial={2} carreraInicial="" yaEntro conAviso={conAviso} />)

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function enviar() {
  const pedidos: FormData[] = []
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    pedidos.push(init.body as FormData)
    return new Response('{"ok":true}', { status: 200 })
  }))
  const user = userEvent.setup()
  await user.type(screen.getByLabelText(T.nombre), 'Álgebra')
  await user.upload(document.querySelector<HTMLInputElement>('input[type="file"]')!, new File(['x'], 'programa.pdf', { type: 'application/pdf' }))
  await user.click(screen.getByRole('button', { name: T.enviar }))
  await vi.waitFor(() => expect(pedidos).toHaveLength(1))
  return pedidos[0]
}

describe('C682 · el email del pedido', () => {
  it('sin aviso: no hay campo de email ni casilla, y el pedido no lleva email', async () => {
    montar(false)
    expect(screen.queryByLabelText(T.email)).toBeNull()
    expect(document.querySelector('input[type="email"]')).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
    const cuerpo = await enviar()
    expect(cuerpo.has('email')).toBe(false)
    expect(cuerpo.has('avisame')).toBe(false)
  })

  it('con aviso: el campo y la casilla, como siempre', () => {
    montar(true)
    expect(screen.getByLabelText(T.email)).toBeTruthy()
    expect(screen.getByRole('checkbox')).toBeTruthy()
  })
})
