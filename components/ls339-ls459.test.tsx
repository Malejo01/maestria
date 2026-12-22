// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { accuracyColorClass } from '@/components/classroom-report-parts'

describe('LS459 · colores de la barra de aciertos', () => {
  it('menos de 60 % flojo, de 60 a 80 % acción, desde 80 % logrado', () => {
    expect(accuracyColorClass(0.59)).toBe('bg-flojo')
    expect(accuracyColorClass(0.6)).toBe('bg-accion')
    expect(accuracyColorClass(0.79)).toBe('bg-accion')
    expect(accuracyColorClass(0.8)).toBe('bg-logrado')
  })
})

describe('LS339 · la explicación cuelga de un h1, sin saltar a h3', () => {
  for (const archivo of ['components/teacher-quiz-review.tsx', 'components/muestra/cuestionario-de-muestra.tsx']) {
    it(`${archivo} pasa nivelBase={2}`, () => {
      expect(readFileSync(archivo, 'utf-8')).toMatch(/<ExplicacionMarkdown[^>]*nivelBase=\{2\}/)
    })
  }
})
