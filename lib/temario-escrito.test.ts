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
    expect(u.recortadoPor).toEqual(['unidades'])
    const t = temarioEscrito(Array.from({ length: 201 }, (_, i) => `tema ${i}`).join('\n'))
    expect(t.recortado).toBe(true)
    expect(t.recortadoPor).toEqual(['temas'])
    expect(t.unidades[0].topics).toHaveLength(200)
    const l = temarioEscrito('x'.repeat(121) + '\nuno')
    expect(l.recortado).toBe(true)
    expect(l.recortadoPor).toEqual(['caracteres'])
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

  it('solo viñetas o números no dan temas y se cuentan como descartados', () => {
    const r = temarioEscrito('-\n•\n*\n1.\n— —\n')
    expect(r.unidades).toEqual([])
    expect(r.descartados).toBe(5)
    expect(temarioEscrito('2024').unidades).toEqual([])
  })
  it('los renglones vacíos de verdad no se cuentan', () => {
    const r = temarioEscrito('uno\n\n   \ndos')
    expect(r.descartados).toBe(0)
  })
  it('una unidad sin nombre es «Unidad N» por posición y «unidad2 Integrales» es un tema', () => {
    const r = temarioEscrito('Unidad 1\n- Límites\n• Derivadas\nunidad2 Integrales\nUnidad:\n3. Series')
    expect(r.unidades.map((u) => [u.name, u.topics.map((t) => t.name)])).toEqual([
      ['Unidad 1', ['Límites', 'Derivadas', 'unidad2 Integrales']],
      ['Unidad 2', ['Series']],
    ])
    expect(r.descartados).toBe(0)
  })
  it('todo en un renglón (comas, ; o largo) no se usa', () => {
    const a = temarioEscrito('Límites, derivadas, integrales y series')
    expect(a.todoEnUnRenglon).toBe(true)
    expect(a.unidades).toEqual([])
    expect(temarioEscrito('palabra '.repeat(190)).todoEnUnRenglon).toBe(true)
    expect(temarioEscrito('Límites\nDerivadas, integrales').todoEnUnRenglon).toBe(false)
    expect(temarioEscrito('Límites').todoEnUnRenglon).toBe(false)
  })
})
