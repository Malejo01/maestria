import { describe, expect, it } from 'vitest'
import { temarioEscrito } from './temario-escrito'

const nombres = (t: string) => temarioEscrito(t).unidades.map((u) => [u.name, u.topics.map((x) => x.name)])

describe('temarioEscrito', () => {
  it('saca viñetas y numeración', () => {
    expect(nombres('- Límites\n• Derivadas\n* Integrales\n1. Series\n2) Fourier\na) Laplace')).toEqual([
      ['Temas', ['Límites', 'Derivadas', 'Integrales', 'Series', 'Fourier', 'Laplace']],
    ])
  })
  it('no confunde «1.5 Derivadas» con numeración', () => {
    expect(nombres('1.5 Derivadas')[0][1]).toEqual(['1.5 Derivadas'])
  })
  it('«Unidad 2: Funciones» y «Funciones:» abren unidad', () => {
    expect(nombres('Unidad 1\nA\nUnidad 2: Funciones\nB\nGeometría:\nC')).toEqual([
      ['Unidad 1', ['A']],
      ['Unidad 2: Funciones', ['B']],
      ['Geometría', ['C']],
    ])
  })
  it('los temas previos a la primera unidad caen en «Unidad 1»', () => {
    expect(nombres('Suelto\nUnidad 2\nA')).toEqual([
      ['Unidad 1', ['Suelto']],
      ['Unidad 2', ['A']],
    ])
  })
  it('«Ejercicios» no es una unidad', () => {
    expect(nombres('Ejercicios resueltos\nBloques de código')).toEqual([['Temas', ['Ejercicios resueltos', 'Bloques de código']]])
  })
  it('; separa y la coma no', () => {
    expect(nombres('Suma; Resta ; Producto, cociente')).toEqual([['Temas', ['Suma', 'Resta', 'Producto, cociente']]])
  })
  it('saca repetidos sin tildes ni mayúsculas dentro de la unidad', () => {
    expect(nombres('Unidad 1\nFunción\nfuncion\nFUNCIÓN\nUnidad 2\nFunción')).toEqual([
      ['Unidad 1', ['Función']],
      ['Unidad 2', ['Función']],
    ])
  })
  it('31 unidades, 201 temas o 121 caracteres recortan y quedan en el tope', () => {
    const u = temarioEscrito(Array.from({ length: 31 }, (_, i) => `Unidad ${i + 1}\nt${i}`).join('\n'))
    expect(u.recortado).toBe(true)
    expect(u.unidades).toHaveLength(30)
    const t = temarioEscrito(Array.from({ length: 201 }, (_, i) => `tema ${i}`).join('\n'))
    expect(t.recortado).toBe(true)
    expect(t.unidades[0].topics).toHaveLength(200)
    const l = temarioEscrito('x'.repeat(121))
    expect(l.recortado).toBe(true)
    expect(l.unidades[0].topics[0].name).toHaveLength(120)
  })
  it('sin recorte no avisa', () => {
    expect(temarioEscrito('uno\ndos').recortado).toBe(false)
  })
  it('texto vacío o de espacios no da unidades', () => {
    expect(temarioEscrito('').unidades).toEqual([])
    expect(temarioEscrito('  \n \t\n').unidades).toEqual([])
  })
  it('«I. Introducción» y «E. coli» conservan la letra; «a) tema» la pierde', () => {
    const t = temarioEscrito('I. Introducción\nE. coli\na) Células\nb) Tejidos').unidades[0].topics.map((x) => x.name)
    expect(t).toEqual(['I. Introducción', 'E. coli', 'Células', 'Tejidos'])
  })
  it('parte renglones por \\r, U+2028 y U+2029', () => {
    expect(temarioEscrito('uno\rdos\u2028tres\u2029cuatro').unidades[0].topics).toHaveLength(4)
  })
  it('las unidades vacías no cuentan para el tope de 30', () => {
    const texto = Array.from({ length: 40 }, (_, i) => `Unidad ${i + 1}:`).join('\n') + '\nUnidad 41\ntema'
    const r = temarioEscrito(texto)
    expect(r.unidades).toHaveLength(1)
    expect(r.recortado).toBe(false)
  })
})
