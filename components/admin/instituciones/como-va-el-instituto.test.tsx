import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ComoVaElInstituto } from './como-va-el-instituto'
import { ALUMNOS_DEL_PROGRAMA as T, etiquetaDeTabla } from '@/lib/textos'

const filas = [
  { programaId: 4, nombre: 'Análisis I', entraron: 12, aceptaron: 5, sobre: 'todos' as const, diagnostico: 9, practicaron: 6 },
  { programaId: 8, nombre: 'Álgebra', entraron: 5, aceptaron: 4, sobre: 'aceptaron' as const, diagnostico: 3, practicaron: 2 },
]

describe('L42 · C546 · la región de la tabla', () => {
  it('no se llama como su sección (axe landmark-unique)', () => {
    const html = renderToStaticMarkup(<ComoVaElInstituto filas={filas} />)
    const region = html.match(/<div[^>]*role="region"[^>]*>/)?.[0] ?? ''
    expect(region).toContain(`aria-label="${etiquetaDeTabla(T.titulo)}"`)
  })
})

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
    // Tabla (2) y tarjetas (2): cada vista marca sus dos cifras.
    expect(html.match(/de los que aceptaron/g)).toHaveLength(4)
  })
  it('CX6: debajo de sm, tarjetas con las tres cifras en grid de 3; desde sm, la tabla', () => {
    expect(html).toContain('sm:hidden')
    expect(html).toContain('grid grid-cols-3')
    expect(html).toMatch(/hidden[^"]*sm:block/)
    expect(html.match(/<dt/g)).toHaveLength(6)
    expect(html.match(/href="\/admin\/programas\/4\/alumnos"/g)).toHaveLength(2)
  })
})
