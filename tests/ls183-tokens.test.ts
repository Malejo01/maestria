import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * LS183 · La materia del alumno con los tokens del sistema: ni tamaños de letra, radios ni colores de shadcn sueltos
 * (`text-sm`, `rounded-xl`, `bg-card`…). Chequeo léxico sobre el código, porque parte de lo que cambió vive en diálogos
 * y estados que ninguna prueba de pantalla abre.
 */
const ARCHIVOS = ['components/subject-content.tsx', 'components/weak-points-section.tsx', 'components/diagnostic-report-card.tsx']
const SUELTAS = /\btext-(?:xs|sm|base|lg|xl)\b|text-\[\d+px\]|\brounded-(?:xl|2xl)\b|\bbg-card\b|\bborder-border\b|\b(?:text|bg|border)-primary\b|\b(?:text|bg|border)-primary\/|muted-foreground/

describe('LS183 · clases sueltas fuera de la materia del alumno', () => {
  for (const archivo of ARCHIVOS) {
    it(archivo, () => {
      const fuente = readFileSync(join(__dirname, '..', archivo), 'utf8')
      expect(fuente.match(SUELTAS)).toBeNull()
    })
  }

  it('lo que se toca en estas pantallas mide 44 px: ni h-8 ni h-9 en botones', () => {
    for (const archivo of ['components/weak-points-section.tsx', 'components/subject-content.tsx']) {
      const fuente = readFileSync(join(__dirname, '..', archivo), 'utf8')
      expect(fuente, archivo).not.toMatch(/<Button[^>]*className="[^"]*\bh-[89]\b/)
    }
  })
})
