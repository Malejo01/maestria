import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ComoVaElInstituto } from './como-va-el-instituto'

const filas = [
  { programaId: 4, nombre: 'Análisis I', entraron: 12, aceptaron: 5, sobre: 'todos' as const, diagnostico: 9, practicaron: 6 },
  { programaId: 8, nombre: 'Álgebra', entraron: 5, aceptaron: 4, sobre: 'aceptaron' as const, diagnostico: 3, practicaron: 2 },
]

describe('CX3 · ComoVaElInstituto', () => {
  const html = renderToStaticMarkup(<ComoVaElInstituto filas={filas} />)
  it('cada fila enlaza al detalle del programa, con th scope="row"', () => {
    expect(html).toContain('href="/admin/programas/4/alumnos"')
    expect(html).toContain('href="/admin/programas/8/alumnos"')
    expect(html.match(/<th scope="row"/g)).toHaveLength(2)
  })
  it('muestra los números exactos y la nota de que no hay nombres', () => {
    expect(html).toContain('>12<')
    expect(html).toContain('>9<')
    expect(html).toContain('De todos, sin nombre')
    expect(html).toContain('Cómo les va a los alumnos')
  })
  it('marca los números que cuentan solo a quienes aceptaron', () => {
    expect(html.match(/de los que aceptaron/g)).toHaveLength(2)
  })
})
