import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * LS183 · La materia del alumno con los tokens del sistema: ni tamaños de letra, radios ni colores de shadcn sueltos
 * (`text-sm`, `rounded-xl`, `bg-card`…). Chequeo léxico sobre el código, porque parte de lo que cambió vive en diálogos
 * y estados que ninguna prueba de pantalla abre.
 */
const ARCHIVOS = ['components/subject-content.tsx', 'components/weak-points-section.tsx', 'components/diagnostic-report-card.tsx']
/**
 * Los primitivos de shadcn (Button, DialogTitle…) llevan sus propios tamaños: `tokens.css` está en `layer(base)` y ahí las
 * utilidades de Tailwind le ganan a `.cuerpo*`, `.nota` y `.titulo-*`. En ellos el tamaño y el peso quedan como clases de Tailwind
 * (no cuentan como «sueltas») y un token tipográfico no hace nada: se prohíbe.
 */
const PRIMITIVOS = /<(?:Button|DialogTitle|DialogDescription|Badge|Textarea)\b/g
const TIPOGRAFICOS = /\b(?:cuerpo-s|cuerpo-l|cuerpo|nota|titulo-m|titulo-l|titulo-xl|etiqueta)\b/

/** Las etiquetas de apertura de los primitivos (con su className, aunque el JSX esté partido en líneas) y el resto del archivo. */
function separar(fuente: string): { primitivos: string[]; resto: string } {
  const primitivos: string[] = []
  let resto = ''
  let desde = 0
  for (const m of fuente.matchAll(PRIMITIVOS)) {
    if (m.index < desde) continue
    let llaves = 0
    let fin = -1
    for (let i = m.index; i < fuente.length; i++) {
      const c = fuente[i]
      if (c === '{') llaves++
      else if (c === '}') llaves--
      else if (c === '>' && llaves === 0 && fuente[i - 1] !== '=') {
        fin = i
        break
      }
    }
    primitivos.push(fuente.slice(m.index, fin + 1))
    resto += fuente.slice(desde, m.index)
    desde = fin + 1
  }
  return { primitivos, resto: resto + fuente.slice(desde) }
}

const SUELTAS = /\btext-(?:xs|sm|base|lg|xl)\b|text-\[\d+px\]|\brounded-(?:xl|2xl)\b|\bbg-card\b|\bborder-border\b|\b(?:text|bg|border)-primary\b|\b(?:text|bg|border)-primary\/|muted-foreground/

describe('LS183 · clases sueltas fuera de la materia del alumno', () => {
  for (const archivo of ARCHIVOS) {
    it(archivo, () => {
      const { resto, primitivos } = separar(readFileSync(join(__dirname, '..', archivo), 'utf8'))
      expect(resto.match(SUELTAS)).toBeNull()
      // En los primitivos, solo lo que no es tipografía (radios, colores y 44 px siguen valiendo).
      expect(primitivos.join('\n').replace(/\btext-(?:xs|sm|base|lg|xl)\b/g, '').match(/\b(?:rounded-(?:xl|2xl)|bg-card|border-border)\b/)).toBeNull()
    })

    it(`${archivo}: los primitivos de shadcn no llevan tokens tipográficos (no les ganan a Tailwind)`, () => {
      const { primitivos } = separar(readFileSync(join(__dirname, '..', archivo), 'utf8'))
      for (const etiqueta of primitivos) expect(etiqueta.match(TIPOGRAFICOS), etiqueta.replace(/\s+/g, ' ').slice(0, 120)).toBeNull()
    })
  }

  it('lo que se toca en estas pantallas mide 44 px: ni h-8 ni h-9 en botones', () => {
    for (const archivo of ['components/weak-points-section.tsx', 'components/subject-content.tsx']) {
      const fuente = readFileSync(join(__dirname, '..', archivo), 'utf8')
      expect(fuente, archivo).not.toMatch(/<Button[^>]*className="[^"]*\bh-[89]\b/)
    }
  })
})
