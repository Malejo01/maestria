import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contraste, TOKENS } from './lib/contraste'

/**
 * EQB6.1 · El foco se ve (H04) y no queda tapado (H02).
 * H04: el anillo por defecto sale de `--foco` pleno; un `outline-ring/NN` o `ring-ring/NN` lo vuelve a bajar a ~2:1.
 */
const RAIZ = join(__dirname, '..')

function archivos(dir: string, salida: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const ruta = join(dir, e.name)
    if (e.isDirectory()) { if (e.name !== 'node_modules') archivos(ruta, salida) }
    else if (/\.(tsx?|css)$/.test(e.name) && !/\.test\./.test(e.name)) salida.push(ruta)
  }
  return salida
}

describe('EQB6.1 · anillo de foco sin opacidad', () => {
  it('ni app/ ni components/ usan (outline|ring)-(ring|foco)/NN', () => {
    const malos = [...archivos(join(RAIZ, 'app')), ...archivos(join(RAIZ, 'components'))].filter((f) =>
      /(?:outline|ring)-(?:ring|foco)\/\d+/.test(readFileSync(f, 'utf8')),
    )
    expect(malos).toEqual([])
  })

  it('el anillo por defecto de globals.css es outline-ring pleno', () => {
    const css = readFileSync(join(RAIZ, 'app', 'globals.css'), 'utf8')
    expect(css).toMatch(/@apply border-border outline-ring;/)
  })

  it('--foco pasa 3:1 contra el fondo en los dos temas', () => {
    for (const tema of ['claro', 'oscuro'] as const) {
      expect(contraste(TOKENS[tema]['foco']!, TOKENS[tema]['superficie-base']!)).toBeGreaterThanOrEqual(3)
    }
  })
})

describe('EQB6.1 · el foco no queda detrás de la barra inferior (H02)', () => {
  const css = readFileSync(join(RAIZ, 'app', 'globals.css'), 'utf8')
  it('html deja scroll-padding-bottom con la barra inferior, la zona segura y 1rem', () => {
    expect(css).toMatch(/html:has\(\[data-barra-inferior\]\)\s*\{[^}]*scroll-padding-bottom:[^;]*var\(--alto-barra-inferior\)[^;]*safe-area-inset-bottom[^;]*1rem/)
  })
  it('--alto-barra-inferior se define en html, no solo en body', () => {
    expect(css).toMatch(/html:has\(\[data-barra-inferior\]\)\s*\{[^}]*--alto-barra-inferior:\s*4rem/)
    expect(css).not.toMatch(/body:has\(\[data-barra-inferior\]\)/)
  })
  it('el Banco publica el alto de su barra pegajosa y el CSS lo suma', () => {
    expect(css).toMatch(/html:has\(\[data-barra-del-banco\]\)\s*\{[^}]*scroll-padding-bottom:[^;]*--alto-barra-de-accion/)
    expect(readFileSync(join(RAIZ, 'components', 'docente', 'banco-con-armado.tsx'), 'utf8')).toContain('useBarraDeAccion')
  })
})
