// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { EnlacesLegales, LegalNotice } from './legal-notice'
import { LEGALES } from '@/lib/textos'

afterEach(cleanup)

describe('LS33 · enlaces legales con zona táctil de 44 px', () => {
  it('en el aviso del ingreso, cada link agranda su zona con un ::after vertical', () => {
    render(<LegalNotice action="ingresar" />)
    for (const nombre of [LEGALES.terminos, LEGALES.privacidad]) {
      const link = screen.getByRole('link', { name: nombre })
      expect(link.className).toContain('relative')
      expect(link.className).toContain('after:absolute')
      expect(link.className).toContain('after:-inset-y-4')
    }
  })

  it('en el pie, cada link mide al menos 44 px (min-h-11)', () => {
    render(<EnlacesLegales />)
    for (const l of screen.getAllByRole('link')) expect(l.className).toContain('min-h-11')
  })
})
