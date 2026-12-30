import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'

/**
 * L62 (BS5) · Lo que el píxel de L60 carga y manda pasa por la CSP con la que sale /profes. La CSP es una sola para toda la
 * app (no por ruta): el navegador se queda con la del primer documento, así que navegar a /precios sin recargar la necesita.
 */
type Regla = { source: string; headers: { key: string; value: string }[] }
const cspDe = async (ruta: string) => {
  const config = (await import('../next.config.mjs')).default as { headers: () => Promise<Regla[]> }
  const reglas = (await config.headers()).filter((r) => r.source === '/:path*' || r.source === ruta)
  const csp = reglas.flatMap((r) => r.headers).filter((h) => h.key.startsWith('Content-Security-Policy'))
  expect(csp.map((h) => h.key)).toEqual(['Content-Security-Policy-Report-Only'])
  return Object.fromEntries(csp[0].value.split('; ').map((d) => [d.split(' ')[0], d.split(' ').slice(1)]))
}
afterEach(() => vi.unstubAllEnvs())

describe('CSP y píxel de Meta', () => {
  it('/profes: el script de connect.facebook.net y las imágenes y conexiones a www.facebook.com', async () => {
    vi.stubEnv('META_PIXEL_ID', '123456789')
    vi.stubEnv('MAESTRIA_CSP_BLOQUEO', '')
    const csp = await cspDe('/profes')
    expect(csp['script-src']).toContain('https://connect.facebook.net')
    expect(csp['img-src']).toContain('https://www.facebook.com')
    expect(csp['connect-src']).toEqual(expect.arrayContaining(['https://www.facebook.com', 'https://connect.facebook.net']))
  })

  it('el script que carga el componente sale de un dominio permitido', () => {
    const componente = readFileSync('components/publico/pixel-de-meta.tsx', 'utf8')
    const dominios = new Set([...componente.matchAll(/https:\/\/([a-z.]+\.(?:net|com))/g)].map((m) => m[1]))
    expect([...dominios]).toEqual(['connect.facebook.net'])
  })
})
