import { describe, expect, it } from 'vitest'
import { origenDeArmar, clavesDeLaUrl, clavesValidas, MAX_CLAVES, materiasDeLasElegidas, urlDeArmarConBanco, urlDeArmarConClaves } from './banco-a-tarea'
import { MAX_PREGUNTAS_POR_TAREA } from './modo-y-cantidad'
import type { PreguntaDelBanco } from './banco'

const p = (clave: string, materiaId: number | null, materia: string, tema = ''): PreguntaDelBanco =>
  ({ clave, quizId: 1, indice: 0, cuestionario: 'C', materiaId, materia, unidad: null, tema, tipo: 'multiple_choice', valoracion: 'sin', creadoEl: '2026-12-01T10:00:00Z', pregunta: {} }) as PreguntaDelBanco

describe('BO5 · urlDeArmarConBanco', () => {
  it('lleva a Armar con la materia, los temas y las preguntas, una por parámetro', () => {
    const url = urlDeArmarConBanco(7, [p('12:3', 7, 'Economía', 'Inflación'), p('g:5', 7, 'Economía', 'Elasticidad')])
    expect(url.startsWith('/teacher?')).toBe(true)
    const q = new URL(url, 'http://x').searchParams
    expect(q.get('seccion')).toBe('tareas')
    expect(q.get('armar')).toBe('1')
    expect(q.get('banco')).toBe('1')
    expect(q.get('materia')).toBe('7')
    expect(q.getAll('preguntas')).toEqual(['12:3', 'g:5'])
    expect(q.getAll('temas')).toEqual(['Inflación', 'Elasticidad'])
  })
  it('sólo lleva las de esa materia; temas sin repetir ni vacíos', () => {
    const url = urlDeArmarConBanco(7, [p('1:0', 7, 'A', 'T'), p('2:0', 8, 'B', 'U'), p('3:0', 7, 'A', 'T'), p('4:0', 7, 'A', ''), p('5:0', null, '', 'V')])
    const q = new URL(url, 'http://x').searchParams
    expect(q.getAll('preguntas')).toEqual(['1:0', '3:0', '4:0'])
    expect(q.getAll('temas')).toEqual(['T'])
  })
})

describe('BO5 · clavesDeLaUrl', () => {
  it('sólo claves con la forma «quiz:índice» o «g:id»; el resto se descarta', () => {
    expect(clavesDeLaUrl(['12:3', 'g:5', "1;DROP", '', 'x:1', '7:', '8:9:1', ' 4:4 '])).toEqual(['12:3', 'g:5'])
  })
  it('BO5b · el tope es el de una tarea (el mismo que el de «Generar»), no un número aparte', () => {
    expect(MAX_CLAVES).toBe(MAX_PREGUNTAS_POR_TAREA)
    expect(MAX_CLAVES).toBe(50)
    expect(clavesDeLaUrl(Array.from({ length: 80 }, (_, i) => `${i + 1}:0`))).toHaveLength(MAX_PREGUNTAS_POR_TAREA)
  })
  it('BO5b · clavesValidas no pone tope (para poder avisar cuántas sobran) pero sí limpia y desduplica', () => {
    expect(clavesValidas([...Array.from({ length: 80 }, (_, i) => `${i + 1}:0`), '1:0', 'x'])).toHaveLength(80)
  })
  it('sin repetidas', () => {
    expect(clavesDeLaUrl(['1:0', '1:0', 'g:2', 'g:2'])).toEqual(['1:0', 'g:2'])
  })
})

describe('BO5 · materiasDeLasElegidas', () => {
  it('las materias distintas de lo elegido, sin las que no tienen materia, con cuántas preguntas tiene cada una', () => {
    const r = materiasDeLasElegidas([p('1:0', 7, 'A'), p('2:0', 8, 'B'), p('3:0', 7, 'A'), p('4:0', null, '')])
    expect(r).toEqual([{ id: 7, nombre: 'A', cuantas: 2 }, { id: 8, nombre: 'B', cuantas: 1 }])
  })
})

describe('CM6a · origen del repaso', () => {
  it('sin origen la URL queda igual; con origen=repaso lo lleva', () => {
    expect(new URL(urlDeArmarConClaves(7, ['1:0'], []), 'http://x').searchParams.has('origen')).toBe(false)
    expect(new URL(urlDeArmarConClaves(7, ['1:0'], [], 'repaso'), 'http://x').searchParams.get('origen')).toBe('repaso')
    expect(new URL(urlDeArmarConBanco(7, []), 'http://x').searchParams.has('origen')).toBe(false)
  })
  it('origenDeArmar solo acepta repaso', () => {
    expect(origenDeArmar('repaso')).toBe('repaso')
    expect(origenDeArmar('otro')).toBeNull()
    expect(origenDeArmar(null)).toBeNull()
  })
})

describe('CM3 · urlDeArmarConClaves', () => {
  it('seccion=tareas, armar=1, banco=1, la materia, una preguntas por clave y los temas sin repetir', () => {
    const q = new URL(urlDeArmarConClaves(7, ['12:1', '12:2', '12:1', 'x;1'], ['Sumas', ' Sumas ', 'Restas', '']), 'http://x').searchParams
    expect(q.get('seccion')).toBe('tareas')
    expect(q.get('armar')).toBe('1')
    expect(q.get('banco')).toBe('1')
    expect(q.get('materia')).toBe('7')
    expect(q.getAll('preguntas')).toEqual(['12:1', '12:2'])
    expect(q.getAll('temas')).toEqual(['Sumas', 'Restas'])
  })
})

describe('CO3 · alumno en la URL de Armar', () => {
  it('sin alumno la URL es idéntica a la de CM3', () => {
    const base = urlDeArmarConClaves(7, ['1:0', '1:2'], ['Sumas'], 'repaso')
    expect(urlDeArmarConClaves(7, ['1:0', '1:2'], ['Sumas'], 'repaso', null)).toBe(base)
    expect(urlDeArmarConClaves(7, ['1:0', '1:2'], ['Sumas'], 'repaso', '')).toBe(base)
    expect(base).not.toContain('alumno=')
  })
  it('con alumno agrega alumno= codificado', () => {
    const url = urlDeArmarConClaves(7, ['1:0'], [], 'repaso', 'a b/c')
    const q = new URL(url, 'http://x').searchParams
    expect(q.get('alumno')).toBe('a b/c')
    expect(q.get('origen')).toBe('repaso')
    expect(url).toContain('alumno=a+b%2Fc')
  })
})

describe('L17-c · el enlace del repaso no lleva la categoría por defecto de lo importado', () => {
  it('saca «Importadas» de los temas del repaso; el Banco queda igual', () => {
    const temas = (url: string) => new URL(url, 'http://x').searchParams.getAll('temas')
    expect(temas(urlDeArmarConClaves(1, ['9:0'], ['Importadas', 'Fracciones'], 'repaso'))).toEqual(['Fracciones'])
    expect(temas(urlDeArmarConClaves(1, ['9:0'], [' Importadas '], 'repaso'))).toEqual([])
    expect(temas(urlDeArmarConClaves(1, ['9:0'], ['Importadas']))).toEqual(['Importadas'])
  })
})
