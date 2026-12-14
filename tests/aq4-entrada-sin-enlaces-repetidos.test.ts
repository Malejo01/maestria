import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * AQ4 · El pie con los enlaces legales de la entrada se esconde cuando la
 * tarjeta ya trae el aviso legal (con los mismos enlaces): antes /sign-in los
 * mostraba dos veces. Es una regla de CSS (`has-[…]`), así que se prueba que
 * esté escrita y que el aviso se marque con el atributo que usa.
 */
describe('entrada · enlaces legales una sola vez', () => {
  it('el layout esconde su pie cuando hay un aviso legal en pantalla', () => {
    const layout = readFileSync('components/entrada/marco-de-entrada.tsx', 'utf8')
    expect(layout).toContain('has-[[data-aviso-legal]]:[&>footer]:hidden')
  })
  it('el aviso legal lleva el atributo', () => {
    expect(readFileSync('components/legal-notice.tsx', 'utf8')).toContain('data-aviso-legal')
  })
})
