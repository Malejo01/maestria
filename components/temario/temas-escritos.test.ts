import { describe, expect, it } from 'vitest'
import type { ProgramUnit } from '@/lib/types'
import { escritosRepetidos, sumarTemasEscritos } from './temas-escritos'

const u = (id: string, ...temas: string[]): ProgramUnit => ({ id, name: `U ${id}`, topics: temas.map((name, i) => ({ id: `${id}${i}`, name, origin: 'custom' })) })

describe('EQG3 · sumarTemasEscritos', () => {
  it('suma lo escrito a su unidad, sin espacios', () => {
    const r = sumarTemasEscritos([u('1'), u('2', 'Áreas')], { 1: '  Fracciones ' })
    expect(r[0].topics.map((t) => t.name)).toEqual(['Fracciones'])
    expect(r[1].topics).toHaveLength(1)
  })

  it('sin nada para sumar (vacío o repetido) devuelve el mismo array', () => {
    const units = [u('1', 'Fracciones')]
    expect(sumarTemasEscritos(units, {})).toBe(units)
    expect(sumarTemasEscritos(units, { 1: '  ' })).toBe(units)
    expect(sumarTemasEscritos(units, { 1: 'Fracciones' })).toBe(units)
  })

  it('el mismo tema escrito en dos unidades se suma una vez', () => {
    const r = sumarTemasEscritos([u('1'), u('2')], { 1: 'Derivadas', 2: 'derivadas' })
    expect(r.flatMap((x) => x.topics)).toHaveLength(1)
  })

  it('un repetido queda aparte: no se borra sin decirlo', () => {
    expect(escritosRepetidos([u('1', 'Fracciones'), u('2'), u('3')], { 1: 'Áreas', 2: 'fracciones', 3: ' ' })).toEqual({ 2: 'fracciones' })
  })
})
