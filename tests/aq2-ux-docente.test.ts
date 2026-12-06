import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { pestanaDeLaUrl, rutaDePestana } from '@/lib/grupo-del-docente'

const RAIZ = join(__dirname, '..')

describe('AQ2 · la X de cierre de los diálogos', () => {
  it('globals.css le da un área táctil de 44 px (2,75 rem) sin tocar el diálogo vendido', () => {
    const css = readFileSync(join(RAIZ, 'app/globals.css'), 'utf8')
    const regla = css.slice(css.indexOf("[data-slot='dialog-content'] > [data-slot='dialog-close']"))
    expect(regla).toMatch(/min-width:\s*2\.75rem/)
    expect(regla).toMatch(/min-height:\s*2\.75rem/)
    // El archivo vendido sigue con su ícono de 16 px: la mejora es sólo de CSS.
    expect(readFileSync(join(RAIZ, 'components/ui/dialog.tsx'), 'utf8')).toContain("[&_svg:not([class*='size-'])]:size-4")
  })
})

describe('AQ2 · la pestaña «Práctica» del grupo', () => {
  it('va en la URL como las otras', () => {
    expect(pestanaDeLaUrl('practica')).toBe('practica')
    expect(rutaDePestana(5, 'practica')).toBe('/teacher/grupos/5?pesta%C3%B1a=practica')
  })
})
