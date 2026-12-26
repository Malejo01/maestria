// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { render } from '@testing-library/react'
import { ExplicacionMarkdown } from '@/components/explicacion-markdown'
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
  it('con nivelBase={2} un encabezado de primer nivel sale como h2; por defecto, como h3', () => {
    const a = render(<ExplicacionMarkdown content={'# Título'} nivelBase={2} />)
    expect(a.container.querySelector('h2')?.textContent).toBe('Título')
    a.unmount()
    const b = render(<ExplicacionMarkdown content={'# Título'} />)
    expect(b.container.querySelector('h3')?.textContent).toBe('Título')
  })

  for (const archivo of ['components/teacher-quiz-review.tsx', 'components/muestra/cuestionario-de-muestra.tsx']) {
    it(`${archivo} pasa nivelBase={2}`, () => {
      expect(readFileSync(archivo, 'utf-8')).toMatch(/<ExplicacionMarkdown[^>]*nivelBase=\{2\}/)
    })
  }
})
