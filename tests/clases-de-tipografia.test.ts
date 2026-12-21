import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

/**
 * CI7 · Las clases de tipografía (`titulo-*`, `cuerpo*`, `nota`) salen de app/tokens.css. Una que no está ahí no da error: el título sale
 * con el tamaño y el peso del texto de al lado (Tailwind resetea los h2/h3). Pasó con `titulo-s`, usada en 15 archivos y nunca definida.
 */
const RAIZ = join(__dirname, '..')
const definidas = new Set([...readFileSync(join(RAIZ, 'app/tokens.css'), 'utf8').matchAll(/^\.((?:titulo|cuerpo)[a-z-]*)\s*\{/gm)].map((m) => m[1]))

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) return n === 'node_modules' || n.startsWith('.') ? [] : archivos(p)
    return /\.tsx$/.test(n) && !/\.test\.tsx$/.test(n) ? [p] : []
  })
}

describe('CI7 · clases de tipografía', () => {
  it('tokens.css define la escala', () => {
    expect([...definidas]).toEqual(expect.arrayContaining(['titulo-xl', 'titulo-l', 'titulo-m', 'cuerpo-l', 'cuerpo', 'cuerpo-s']))
  })

  it('toda clase titulo-* o cuerpo* usada en app/ y components/ existe en tokens.css', () => {
    const faltan: string[] = []
    for (const f of [...archivos(join(RAIZ, 'app')), ...archivos(join(RAIZ, 'components'))]) {
      const texto = readFileSync(f, 'utf8')
      for (const m of texto.matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\}|\{cn\(([^)]*)\)\})/g)) {
        // Dentro de cn(...) solo cuentan los textos entre comillas, no los nombres de variables.
        const crudo = m[3] !== undefined ? [...m[3].matchAll(/'([^']*)'/g)].map((s) => s[1]).join(' ') : (m[1] ?? m[2] ?? '')
        const clases = crudo.split(/\s+/)
        for (const c of clases) {
          const base = c.split(':').pop() ?? ''
          if (/^(titulo|cuerpo)(-[a-z]+)?$/.test(base) && !definidas.has(base)) faltan.push(`${f.slice(RAIZ.length + 1)}: ${base}`)
        }
      }
    }
    expect(faltan).toEqual([])
  })
})
