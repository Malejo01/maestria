// @vitest-environment jsdom
/** L51 · C619: los rótulos de los totales y la nota con su escala (de 0 a 10: app/api/autodidacta/[id]/resultados). */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { TotalesDeLink } from './totales-de-link'

afterEach(cleanup)

describe('C619', () => {
  it('dice a quiénes cuenta y la nota lleva la escala', () => {
    const { container } = render(<TotalesDeLink totales={{ abiertos: 1, alumnos: 5, practicas: 30, promedio: 6.8 }} />)
    expect(container.textContent).toContain('Alumnos en cursos con 5 o más')
    expect(container.textContent).toContain('6,8 de 10')
  })

  it('sin dato, dice por qué, sin escala', () => {
    const { container } = render(<TotalesDeLink totales={{ abiertos: 1, alumnos: 5, practicas: null, promedio: null }} />)
    expect(container.textContent!.match(/Se muestra cuando 5 o más practicaron/g)).toHaveLength(2)
    expect(container.textContent).not.toContain('de 10')
  })
})
