// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { NotacionDeLaMateria } from './notacion-decimal'
import { LaTeXRenderer } from './latex-renderer'
import { ExplicacionMarkdown } from './explicacion-markdown'
import { RespuestaDibujada } from './respuesta-dibujada'
import { conFormulas } from './quiz-answer-inputs/con-formulas'

/** EQE5.5 · En programación el punto es punto. Datos ficticios. */
afterEach(cleanup)

const todo = (
  <>
    <LaTeXRenderer content="Python 3.12" />
    <ExplicacionMarkdown content="La versión es 2.5 y **vale 0.5**" />
    <RespuestaDibujada partes={['x = 2.5']} />
    <p>{conFormulas('7.5')}</p>
  </>
)

describe('NotacionDeLaMateria', () => {
  it('en una materia de programación no convierte', () => {
    const { container } = render(<NotacionDeLaMateria materia="Programación">{todo}</NotacionDeLaMateria>)
    for (const t of ['3.12', '2.5', '0.5', 'x = 2.5', '7.5']) expect(container.textContent).toContain(t)
  })
  it.each(['Matemática', undefined])('en %s, coma como siempre', (materia) => {
    const { container } = render(<NotacionDeLaMateria materia={materia}>{todo}</NotacionDeLaMateria>)
    for (const t of ['3,12', '2,5', '0,5', 'x = 2,5', '7,5']) expect(container.textContent).toContain(t)
  })
  it('sin nadie que lo diga, coma', () => {
    expect(render(todo).container.textContent).toContain('3,12')
  })
})
