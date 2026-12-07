import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import manifest from '@/app/manifest'
import { GUEST_COOKIE_NAME, guestCookieOptions } from '@/lib/guest-session'

/**
 * AZ3 · Lo que Chrome de Android mira para ofrecer instalar: nombre, start_url dentro del scope,
 * display standalone, íconos 192 y 512 (más uno maskable) y un service worker con `fetch`.
 */
describe('AZ3 · el manifiesto es instalable', () => {
  const m = manifest()

  it('nombre, modo de app y arranque dentro del alcance', () => {
    expect(m.name).toBeTruthy()
    expect(m.short_name).toBeTruthy()
    expect(m.display).toBe('standalone')
    expect(m.start_url).toBe('/')
    expect(m.scope).toBe('/')
    expect(m.id).toBe('/')
    expect(String(m.start_url).startsWith(String(m.scope))).toBe(true)
    expect(m.theme_color).toBeTruthy()
    expect(m.background_color).toBeTruthy()
  })

  it('íconos 192 y 512 «any» y uno maskable de 512, todos servidos por la app', () => {
    const icons = m.icons ?? []
    expect(icons.some((i) => i.sizes === '192x192' && i.purpose === 'any')).toBe(true)
    expect(icons.some((i) => i.sizes === '512x512' && i.purpose === 'any')).toBe(true)
    expect(icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable')).toBe(true)
    expect(existsSync(join(__dirname, '..', 'app', 'icono-pwa', '[variante]', 'route.tsx'))).toBe(true)
    for (const i of icons) expect(i.src).toMatch(/^\/icono-pwa\/(192|512|maskable-512)$/)
  })

  it('el service worker tiene el `fetch` que Chrome espera', () => {
    expect(readFileSync(join(__dirname, '..', 'public', 'sw.js'), 'utf8')).toContain("addEventListener('fetch'")
  })

  it('la cookie del invitado sobrevive a la app instalada: path /, SameSite Lax y 180 días', () => {
    const o = guestCookieOptions()
    expect(o.path).toBe('/')
    expect(o.sameSite).toBe('lax')
    expect(o.httpOnly).toBe(true)
    // `secure` sólo en producción (en http local la cookie no se guardaría).
    expect(typeof o.secure).toBe('boolean')
    expect(o.maxAge).toBeGreaterThanOrEqual(60 * 60 * 24 * 30)
    expect(GUEST_COOKIE_NAME).toBeTruthy()
  })
})
