import { describe, expect, it } from 'vitest'
import { esMismoOrigen } from '@/lib/origen-del-pedido'

const pedido = (headers: Record<string, string>) => new Request('https://sitio.test/api/i/x/pedir-materia', { method: 'POST', headers })

describe('esMismoOrigen', () => {
  it('sin Origin pasa (no hay cookie de navegador)', () => expect(esMismoOrigen(pedido({}))).toBe(true))
  it('el mismo host pasa', () => expect(esMismoOrigen(pedido({ origin: 'https://sitio.test', host: 'sitio.test' }))).toBe(true))
  it('con el host reenviado por la plataforma', () => expect(esMismoOrigen(pedido({ origin: 'https://sitio.test', 'x-forwarded-host': 'sitio.test', host: 'interno' }))).toBe(true))
  it('otro sitio no pasa', () => expect(esMismoOrigen(pedido({ origin: 'https://malo.test', host: 'sitio.test' }))).toBe(false))
  it('un Origin ilegible no pasa', () => expect(esMismoOrigen(pedido({ origin: 'no-es-una-url', host: 'sitio.test' }))).toBe(false))
})
