import { describe, expect, it } from 'vitest'
import { hrefDeArmarConTemas, TEMAS_EN_LA_URL } from './armar-desde-el-curso'

const leer = (href: string) => new URL(href, 'https://x.test')

describe('hrefDeArmarConTemas', () => {
  it('va a Armar con la materia y un `temas=` por tema', () => {
    const u = leer(hrefDeArmarConTemas(9, ['Límites', 'Series, sucesiones']))
    expect(u.pathname).toBe('/teacher')
    expect(u.searchParams.get('seccion')).toBe('tareas')
    expect(u.searchParams.get('armar')).toBe('1')
    expect(u.searchParams.get('materia')).toBe('9')
    expect(u.searchParams.getAll('temas')).toEqual(['Límites', 'Series, sucesiones'])
  })

  it('nunca lleva `alumno=` ni otro parámetro', () => {
    const u = leer(hrefDeArmarConTemas(9, ['Límites', 'x&alumno=1']))
    expect([...new Set(u.searchParams.keys())].sort()).toEqual(['armar', 'materia', 'seccion', 'temas'])
  })

  it('sin vacíos ni repetidos, y con el tope', () => {
    const muchos = [' A ', 'A', '', ...Array.from({ length: 10 }, (_, i) => `T${i}`)]
    const temas = leer(hrefDeArmarConTemas(9, muchos)).searchParams.getAll('temas')
    expect(temas).toHaveLength(TEMAS_EN_LA_URL)
    expect(temas.slice(0, 2)).toEqual(['A', 'T0'])
  })
})
