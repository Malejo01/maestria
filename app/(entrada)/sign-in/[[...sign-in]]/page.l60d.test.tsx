import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactElement } from 'react'

/** L60-7 · El user agent lo lee el servidor. */
const m = vi.hoisted(() => ({ ua: '' }))
vi.mock('next/headers', () => ({ headers: async () => new Headers(m.ua ? { 'user-agent': m.ua } : {}) }))
vi.mock('@/lib/ingreso-email', () => ({ emailDisponible: () => true }))
vi.mock('@/lib/pixel-visitante', () => ({ pixelParaPagina: async () => null }))
vi.mock('./ingreso-cliente', () => ({ IngresoCliente: () => null }))

import Pagina from './page'
import { IngresoCliente } from './ingreso-cliente'

const enApp = async () => {
  const hijos = ((await Pagina({})) as ReactElement<{ children: ReactElement<{ enApp?: boolean }>[] }>).props.children
  return hijos.find((h) => h.type === IngresoCliente)?.props.enApp
}

beforeEach(() => {
  m.ua = ''
})

describe('/sign-in · enApp', () => {
  it('según el user agent del pedido', async () => {
    expect(await enApp()).toBe(false)
    m.ua = 'Mozilla/5.0 Instagram 300'
    expect(await enApp()).toBe(true)
  })
})
