/** L62-8 · La hoja aclara qué tareas cuenta. */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/link', () => ({ default: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }))

import { InformeDelPiloto } from './informe-del-piloto'

const NOTA = 'Cuenta las tareas de los grupos armados desde el programa del instituto.'
const hoja = (actividad: unknown) =>
  renderToStaticMarkup(
    <InformeDelPiloto
      instituto="I" periodo="p" generado="g" turnos={[]} hrefTodo="/t" hrefVolver="/v" turnoElegido={false}
      informe={{ programas: [], actividad } as never}
    />,
  )

describe('actividad del instituto', () => {
  it('lleva la aclaración de las tareas, y se imprime', () => {
    const html = hoja({ docentes: 1, tareas: 2, cursos: { abiertos: 0, cerrados: 0 } })
    expect(html).toContain(NOTA)
    expect(html).not.toMatch(new RegExp(`print:hidden[^>]*>${NOTA}`))
  })

  it('sin la actividad no aparece', () => {
    expect(hoja(undefined)).not.toContain(NOTA)
  })
})
