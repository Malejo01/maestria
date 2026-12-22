import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

let params: Record<string, string | string[]> | null = {}
vi.mock('next/navigation', () => ({ useParams: () => params }))

import { destinoDelInstituto, IrAlInstituto } from './ir-al-instituto'

const href = () => renderToStaticMarkup(<IrAlInstituto>Ir al inicio</IrAlInstituto>).match(/href="([^"]*)"/)?.[1]

describe('IrAlInstituto (DD3 · C245)', () => {
  beforeEach(() => {
    params = {}
  })

  it('con slug, apunta al portal del instituto', () => {
    params = { slug: 'instituto-demo' }
    expect(href()).toBe('/i/instituto-demo')
  })

  it('sin slug, apunta a la portada', () => {
    expect(href()).toBe('/')
    params = null
    expect(href()).toBe('/')
  })

  it('un slug con caracteres raros sale codificado y nunca absoluto ni con //', () => {
    params = { slug: 'a b/c' }
    const h = href()!
    expect(h).toBe('/i/a%20b%2Fc')
    expect(h.startsWith('//')).toBe(false)
    expect(h).not.toMatch(/^[a-z]+:/i)
    for (const raro of ['//evil.com', 'https://evil.com', '/\\evil', '..']) {
      const d = destinoDelInstituto(raro)
      expect(d.startsWith('/i/')).toBe(true)
      expect(d.startsWith('//')).toBe(false)
    }
  })

  it('un slug vacío o que no es texto vuelve a la portada', () => {
    expect(destinoDelInstituto('')).toBe('/')
    expect(destinoDelInstituto('  ')).toBe('/')
    expect(destinoDelInstituto(undefined)).toBe('/')
    expect(destinoDelInstituto(['a', 'b'])).toBe('/i/a')
  })
})
