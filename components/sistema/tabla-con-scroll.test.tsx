// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { TablaConScroll } from './tabla-con-scroll'

afterEach(cleanup)

const tabla = (
  <table>
    <caption className="sr-only">Alumnos</caption>
    <tbody>
      <tr>
        <th scope="row">Ana</th>
        <td>9</td>
      </tr>
    </tbody>
  </table>
)

describe('LS460 · TablaConScroll', () => {
  it('es una región con nombre, alcanzable con el teclado y con el foco visible', () => {
    render(<TablaConScroll etiqueta="Notas del grupo">{tabla}</TablaConScroll>)
    const region = screen.getByRole('region', { name: 'Notas del grupo' })
    expect(region.getAttribute('tabindex')).toBe('0')
    expect(region.className).toContain('overflow-x-auto')
    expect(region.className).toContain('focus-visible:outline-foco')
    expect(region.querySelector('table')).not.toBeNull()
  })

  it('con primeraFija, la primera columna queda pegada a la izquierda con fondo de token', () => {
    render(<TablaConScroll etiqueta="x" primeraFija>{tabla}</TablaConScroll>)
    const clase = screen.getByRole('region').className
    expect(clase).toContain('[&_tr>:first-child]:sticky')
    expect(clase).toContain('[&_tr>:first-child]:left-0')
    expect(clase).toContain('[&_tr>:first-child]:bg-superficie-tarjeta')
  })

  it('sin primeraFija, no fija nada', () => {
    render(<TablaConScroll etiqueta="x">{tabla}</TablaConScroll>)
    expect(screen.getByRole('region').className).not.toContain('sticky')
  })

  it('deja pasar el className del contenedor (planillas con encabezado fijo)', () => {
    render(<TablaConScroll etiqueta="x" className="max-h-[70vh]">{tabla}</TablaConScroll>)
    expect(screen.getByRole('region').className).toContain('max-h-[70vh]')
  })
})
