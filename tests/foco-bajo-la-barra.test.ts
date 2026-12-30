import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * L66 (ux84b) · En el cuestionario, con Tab, el foco no queda detrás de la barra de acción. Es `scroll-margin` sobre lo enfocado y no
 * `scroll-padding` en html: el motor ya suma el alto de la barra como margen a lo que desplaza solo (la explicación, COM9b), y con
 * las dos cosas se contaba dos veces.
 */
const leer = (ruta: string) => readFileSync(join(process.cwd(), ruta), 'utf8')
const css = leer('app/globals.css').replace(/\/\*[\s\S]*?\*\//g, '')
const regla = /html:has\(\[data-quiz-header\]\)\s+main\s+:focus-visible\s*\{([^}]*)\}/.exec(css)?.[1]

describe('foco bajo la barra del cuestionario', () => {
  it('lo enfocado deja abajo el alto medido de la barra más un aire, de token', () => {
    expect(regla?.trim()).toBe('scroll-margin-bottom: calc(var(--alto-barra-de-accion, 0px) + var(--espacio-4));')
  })

  it('no hay scroll-padding para esa pantalla', () => {
    expect(css).not.toMatch(/data-quiz-header[^{]*\{[^}]*scroll-padding/)
  })

  it('el motor sigue teniendo el <main> y la barra de la que depende la regla', () => {
    const motor = leer('components/quiz-engine.tsx')
    expect(motor).toContain('<main ')
    expect(motor).toContain('data-quiz-header=""')
    expect(motor).toContain('data-quiz-action-bar=""')
  })
})
