import { describe, expect, it } from 'vitest'
import { etiquetaDeGrado } from '@/lib/agregar-alumno'
import { ADMIN_INSTITUCIONES, PROGRAMAS_ADMIN } from '@/lib/textos'

/** El año se escribe igual en el admin y en el portal: «1.er año», «2.º año», «3.er año». */
describe('el año de cursada en admin e institución', () => {
  it.each([
    [1, '1.er año'],
    [2, '2.º año'],
    [3, '3.er año'],
  ])('año %i', (n, esperado) => {
    expect(ADMIN_INSTITUCIONES.asignar.anio(n)).toBe(esperado)
    expect(PROGRAMAS_ADMIN.lista.anio(n)).toBe(esperado)
    expect(PROGRAMAS_ADMIN.lista.pedido('3/12', n)).toBe(`Pedido por un alumno · 3/12 · ${esperado}`)
    expect(PROGRAMAS_ADMIN.editor.pedidoDeAlumno('3/12', n)).toContain(`(${esperado})`)
  })
})

describe('el año en «Agregar alumno»', () => {
  it('igual que en el resto, y lo que no es un año queda tal cual', () => {
    expect(etiquetaDeGrado('1° año')).toBe('1.er año')
    expect(etiquetaDeGrado('2° año')).toBe('2.º año')
    expect(etiquetaDeGrado('3° año')).toBe('3.er año')
    expect(etiquetaDeGrado('Sin definir')).toBe('Sin definir')
  })
})
