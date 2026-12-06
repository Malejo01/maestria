import { afterEach, describe, expect, it, vi } from 'vitest'
import { URL_DEL_SITIO_POR_DEFECTO, urlDelPedido, urlDelSitio } from './sitio'

afterEach(() => vi.unstubAllEnvs())

describe('urlDelPedido (AO7)', () => {
  const pedido = (url: string, headers: Record<string, string> = {}) => new Request(url, { headers })

  it('sin variable, sale del origen del pedido (staging no apunta a producción)', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '')
    expect(urlDelPedido(pedido('http://localhost:3000/api/x'))).toBe('http://localhost:3000')
    expect(urlDelPedido(pedido('http://interno/api/x', { 'x-forwarded-host': 'maestria-staging.vercel.app', 'x-forwarded-proto': 'https' }))).toBe('https://maestria-staging.vercel.app')
  })
  it('con la variable cargada manda la variable', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://mi-dominio.example/')
    expect(urlDelPedido(pedido('http://localhost:3000/api/x'))).toBe('https://mi-dominio.example')
  })
  it('un anfitrión raro no se usa', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '')
    expect(urlDelPedido(pedido('http://localhost:3000/x', { 'x-forwarded-host': 'a.com/evil', 'x-forwarded-proto': 'https' }))).toBe('http://localhost:3000')
  })
  it('un host ajeno con forma válida no se usa: va el sitio', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '')
    expect(urlDelPedido(pedido('http://interno/x', { 'x-forwarded-host': 'evil.com', 'x-forwarded-proto': 'https' }))).toBe(URL_DEL_SITIO_POR_DEFECTO)
  })
  it('urlDelSitio no cambia', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '')
    expect(urlDelSitio()).toBe(URL_DEL_SITIO_POR_DEFECTO)
  })
})
