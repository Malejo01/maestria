import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { INFORME_IMPRESO } from '@/lib/textos'

/** EQB6.1 (H01) · Las tablas que se desplazan a los costados se alcanzan con teclado (axe: scrollable-region-focusable). */
describe('EQB6.1 · tablas del informe para imprimir', () => {
  const fuente = readFileSync(join(__dirname, 'informe-para-imprimir.tsx'), 'utf8')
  it('el contenedor con overflow-x-auto es una región con nombre, enfocable y con foco visible', () => {
    const div = fuente.match(/<div\s[^>]*overflow-x-auto[\s\S]*?>/)![0]
    expect(div).toContain('role="region"')
    expect(div).toContain('tabIndex={0}')
    expect(div).toContain('aria-label={T.tablaDesplazable(etiqueta)}')
    expect(div).toContain('focus-visible:outline-foco')
  })
  it('el nombre sale de lib/textos.ts', () => {
    expect(INFORME_IMPRESO.tablaDesplazable('Notas')).toBe('Notas (se desplaza a los costados)')
  })
})
