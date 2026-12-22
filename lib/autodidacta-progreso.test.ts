import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  RESPUESTAS_PARA_TENER_DATO,
  cambiosDeLaPractica,
  fotoDeNiveles,
  guardarFoto,
  leerFoto,
  nivelDelTema,
  progresoPorUnidad,
  queCambio,
  respuestasQueFaltan,
  resumenDeLaMateria,
  temasConPocasRespuestas,
  temasSinEvaluar,
} from './autodidacta-progreso'

const e = (tema: string, estado: 'sabido' | 'reforzar' | 'sin_datos', correctas: number, total: number) => ({ tema, estado, correctas, total })

describe('BI2 · nivel de un tema', () => {
  it('sabido es Bien; sin datos es Sin datos', () => {
    expect(nivelDelTema(e('a', 'sabido', 3, 4))).toBe('bien')
    expect(nivelDelTema(e('a', 'sin_datos', 0, 0))).toBe('sin_datos')
    expect(nivelDelTema(e('a', 'sin_datos', 1, 1))).toBe('sin_datos')
  })
  it('a reforzar: desde la mitad de aciertos es Regular, por debajo Flojo', () => {
    expect(nivelDelTema(e('a', 'reforzar', 1, 2))).toBe('regular')
    expect(nivelDelTema(e('a', 'reforzar', 3, 5))).toBe('regular')
    expect(nivelDelTema(e('a', 'reforzar', 0, 1))).toBe('flojo')
    expect(nivelDelTema(e('a', 'reforzar', 1, 4))).toBe('flojo')
  })
})

describe('BI2 · cuántas respuestas faltan', () => {
  it('sólo faltan en los temas sin datos', () => {
    expect(RESPUESTAS_PARA_TENER_DATO).toBe(2)
    expect(respuestasQueFaltan(e('a', 'sin_datos', 0, 0))).toBe(2)
    expect(respuestasQueFaltan(e('a', 'sin_datos', 1, 1))).toBe(1)
    expect(respuestasQueFaltan(e('a', 'reforzar', 0, 1))).toBe(0)
    expect(respuestasQueFaltan(e('a', 'sabido', 3, 3))).toBe(0)
  })
})

describe('BI2 · progreso por unidad', () => {
  const unidades = [
    { id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Fracciones' }, { id: 't2', name: 'Decimales' }] },
    { id: 'u2', name: 'Unidad 2', topics: [{ id: 't3', name: 'Geometría' }] },
  ]
  const estados = [e('Fracciones', 'reforzar', 0, 2), e('Decimales', 'sabido', 3, 3), e('Geometría', 'sin_datos', 0, 0)]

  it('agrupa por unidad y resume', () => {
    const r = progresoPorUnidad(unidades, estados)
    expect(r).toHaveLength(2)
    expect(r[0].nombre).toBe('Unidad 1')
    expect(r[0].temas.map((t) => t.nivel)).toEqual(['flojo', 'bien'])
    expect(r[0].resumen).toEqual({ bien: 1, regular: 0, flojo: 1, sinDatos: 0, total: 2 })
    expect(r[1].resumen).toEqual({ bien: 0, regular: 0, flojo: 0, sinDatos: 1, total: 1 })
    expect(r[1].temas[0].faltan).toBe(2)
  })
  it('la proporción de la barra sale de las respuestas', () => {
    const r = progresoPorUnidad(unidades, estados)
    expect(r[0].temas[1].proporcion).toBe(1)
    expect(r[0].temas[0].proporcion).toBe(0)
    expect(r[1].temas[0].proporcion).toBe(0)
  })
  it('un tema sin estado queda Sin datos', () => {
    const r = progresoPorUnidad(unidades, [])
    expect(r[0].temas.every((t) => t.nivel === 'sin_datos' && t.faltan === 2)).toBe(true)
  })
})

describe('BI2 · qué cambió', () => {
  const antes = fotoDeNiveles([e('Fracciones', 'reforzar', 0, 2), e('Decimales', 'sabido', 3, 3), e('Geometría', 'sin_datos', 0, 0)])
  it('lista sólo los temas que cambiaron de nivel', () => {
    const despues = fotoDeNiveles([e('Fracciones', 'reforzar', 2, 4), e('Decimales', 'sabido', 3, 3), e('Geometría', 'reforzar', 0, 1)])
    expect(queCambio(antes, despues)).toEqual([
      { tema: 'Fracciones', de: 'flojo', a: 'regular', mejoro: true },
      { tema: 'Geometría', de: 'sin_datos', a: 'flojo', mejoro: false },
    ])
  })
  it('sin cambios, vacío; y sin foto de antes, vacío', () => {
    expect(queCambio(antes, antes)).toEqual([])
    expect(queCambio(null, antes)).toEqual([])
  })
  it('marca si bajó', () => {
    const despues = fotoDeNiveles([e('Fracciones', 'reforzar', 0, 2), e('Decimales', 'reforzar', 3, 6), e('Geometría', 'sin_datos', 0, 0)])
    expect(queCambio(antes, despues)).toEqual([{ tema: 'Decimales', de: 'bien', a: 'regular', mejoro: false }])
  })
  it('ignora temas que no estaban antes', () => {
    expect(queCambio(antes, { ...antes, Nuevo: 'bien' })).toEqual([])
  })
})

describe('BI2 · foto en sessionStorage', () => {
  const almacen = () => {
    const m = new Map<string, string>()
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
  }
  const foto = { niveles: { x: 'bien' as const }, resultados: 3 }
  it('guarda, lee y borra al leer', () => {
    const a = almacen()
    guardarFoto(a, 7, foto)
    expect(leerFoto(a, 7)).toEqual(foto)
    expect(leerFoto(a, 7)).toBeNull()
  })
  it('sin almacén o con basura, null', () => {
    expect(leerFoto(null, 7)).toBeNull()
    const a = almacen()
    a.setItem('maestria-autodidacta-foto-7', '{no es json')
    expect(leerFoto(a, 7)).toBeNull()
    a.setItem('maestria-autodidacta-foto-7', JSON.stringify({ x: 'bien' }))
    expect(leerFoto(a, 7)).toBeNull()
  })
})

describe('BI2 · el mensaje sólo si hubo una práctica nueva', () => {
  const antes = { niveles: fotoDeNiveles([e('Fracciones', 'reforzar', 0, 2)]), resultados: 4 }
  const despues = fotoDeNiveles([e('Fracciones', 'reforzar', 2, 4)])
  it('práctica completa (un resultado más): cambios', () => {
    expect(cambiosDeLaPractica(antes, despues, 5)).toEqual([{ tema: 'Fracciones', de: 'flojo', a: 'regular', mejoro: true }])
  })
  it('práctica completa sin cambios de nivel: lista vacía', () => {
    expect(cambiosDeLaPractica(antes, antes.niveles, 5)).toEqual([])
  })
  it('práctica abandonada (mismos resultados) o sin foto: nada', () => {
    expect(cambiosDeLaPractica(antes, despues, 4)).toBeNull()
    expect(cambiosDeLaPractica(null, despues, 5)).toBeNull()
  })
})

describe('BI2 · la práctica autodidacta llega a «Mi progreso»', () => {
  it('results-screen guarda el intento con el nombre de la materia como subject', () => {
    const fuente = readFileSync(resolve(__dirname, '../components/results-screen.tsx'), 'utf8')
    expect(fuente).toMatch(/cola\.encolar\(clientAttemptId, \{\s*subject: config\.subjectName,/)
  })
})

describe('P3-17 · resumen de la materia', () => {
  const unidades = [
    { id: 'u1', name: 'Números', topics: [{ name: 'A' }, { name: 'B' }, { name: 'C' }] },
    { id: 'u2', name: 'Geometría', topics: [{ name: 'D' }, { name: 'E' }] },
  ]
  const estados = [e('A', 'sabido', 4, 4), e('B', 'reforzar', 3, 5), e('C', 'reforzar', 1, 5), e('D', 'sin_datos', 1, 1), e('Viejo', 'sabido', 9, 9)]

  it('cuenta por nivel sobre los temas actuales de las unidades (un tema quitado no cuenta)', () => {
    expect(resumenDeLaMateria(unidades, estados)).toEqual({ bien: 1, regular: 1, flojo: 1, sinDatos: 2, total: 5 })
  })

  it('la suma por unidad es igual a la cifra global', () => {
    const porUnidad = progresoPorUnidad(unidades, estados).map((u) => u.resumen)
    const suma = (k: 'bien' | 'regular' | 'flojo' | 'sinDatos' | 'total') => porUnidad.reduce((n, r) => n + r[k], 0)
    const global = resumenDeLaMateria(unidades, estados)
    for (const k of ['bien', 'regular', 'flojo', 'sinDatos', 'total'] as const) expect(global[k]).toBe(suma(k))
  })

  it('«sin datos» es lo mismo que cuenta la página: sin evaluar más pocas respuestas', () => {
    const nombres = unidades.flatMap((u) => u.topics.map((t) => t.name))
    expect(resumenDeLaMateria(unidades, estados).sinDatos).toBe(temasSinEvaluar(nombres, estados) + temasConPocasRespuestas(nombres, estados))
  })

  it('sin unidades, todo en cero', () => {
    expect(resumenDeLaMateria([], estados)).toEqual({ bien: 0, regular: 0, flojo: 0, sinDatos: 0, total: 0 })
  })

  it('un tema con el mismo nombre en dos unidades cuenta en cada una, igual que el detalle', () => {
    const repetido = [{ id: 'a', name: 'A', topics: [{ name: 'X' }] }, { id: 'b', name: 'B', topics: [{ name: 'X' }] }]
    expect(resumenDeLaMateria(repetido, [e('X', 'sabido', 3, 3)])).toEqual({ bien: 2, regular: 0, flojo: 0, sinDatos: 0, total: 2 })
  })
})
