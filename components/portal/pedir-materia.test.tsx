// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { PedirMateria } from './pedir-materia'
import { PEDIR_MATERIA as T } from '@/lib/textos'

const montar = (conAviso: boolean) =>
  render(<PedirMateria slug="instituto-demo" instituto="Instituto Demo" carreras={[]} anioInicial={2} carreraInicial="" yaEntro conAviso={conAviso} />)

const casilla = () => screen.queryByRole('checkbox', { name: T.avisame }) as HTMLInputElement | null

let pedidos: FormData[] = []
beforeEach(() => {
  pedidos = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: { body?: unknown }) => {
      if (init?.body instanceof FormData) pedidos.push(init.body)
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function completarYEnviar(user: ReturnType<typeof userEvent.setup>, email: string, tildar: boolean) {
  await user.type(screen.getByLabelText(T.nombre), 'Lengua (ficticia)')
  await user.upload(screen.getByLabelText(T.programa), new File(['%PDF-1.4 ficticio'], 'programa.pdf', { type: 'application/pdf' }))
  if (email) await user.type(screen.getByLabelText(T.email), email)
  if (tildar) await user.click(casilla()!)
  await user.click(screen.getByRole('button', { name: T.enviar }))
}

describe('PedirMateria · la casilla «Avisame» (COM8a)', () => {
  it('5 · sin la 083 (conAviso apagado) no hay casilla y el email es el de siempre', () => {
    montar(false)
    expect(casilla()).toBeNull()
    expect(screen.getByText(T.emailAyuda)).toBeTruthy()
  })

  it('4 · con la 083 la casilla aparece sin tildar y deshabilitada mientras no haya un email escrito', () => {
    montar(true)
    expect(casilla()).not.toBeNull()
    expect(casilla()!.checked).toBe(false)
    expect(casilla()!.disabled).toBe(true)
    expect(screen.getByText(T.avisameAyuda)).toBeTruthy()
  })

  it('se habilita con un email, se tilda, y si se borra el email se destilda y se deshabilita', async () => {
    const user = userEvent.setup()
    montar(true)
    await user.type(screen.getByLabelText(T.email), 'stg-com8-1@example.com')
    expect(casilla()!.disabled).toBe(false)
    await user.click(casilla()!)
    expect(casilla()!.checked).toBe(true)
    await user.clear(screen.getByLabelText(T.email))
    expect(casilla()!.checked).toBe(false)
    expect(casilla()!.disabled).toBe(true)
  })

  it('un email solo con espacios no habilita la casilla', async () => {
    const user = userEvent.setup()
    montar(true)
    await user.type(screen.getByLabelText(T.email), '   ')
    expect(casilla()!.disabled).toBe(true)
  })

  it('tildada, el pedido lleva avisame y el email', async () => {
    const user = userEvent.setup()
    montar(true)
    await completarYEnviar(user, 'stg-com8-1@example.com', true)
    expect(await screen.findByText(T.gracias)).toBeTruthy()
    expect(pedidos).toHaveLength(1)
    expect(pedidos[0].get('avisame')).toBe('true')
    expect(pedidos[0].get('email')).toBe('stg-com8-1@example.com')
  })

  it('sin tildar, el pedido no lleva avisame', async () => {
    const user = userEvent.setup()
    montar(true)
    await completarYEnviar(user, 'stg-com8-1@example.com', false)
    expect(await screen.findByText(T.gracias)).toBeTruthy()
    expect(pedidos[0].has('avisame')).toBe(false)
  })

  it('«Pedir otra materia» deja la casilla sin tildar otra vez', async () => {
    const user = userEvent.setup()
    montar(true)
    await completarYEnviar(user, 'stg-com8-1@example.com', true)
    await user.click(await screen.findByRole('button', { name: T.otroPedido }))
    expect(casilla()!.checked).toBe(false)
    expect(casilla()!.disabled).toBe(true)
  })
})
