import { describe, expect, it } from 'vitest'
import {
  APELLIDOS_DE_EJEMPLO,
  elegirTemas,
  generarSeguimiento,
  MATERIAS_FICTICIAS,
  NOMBRES_DE_EJEMPLO,
  ordenarAlumnos,
} from './seguimiento-ejemplo'

const TEMAS = Array.from({ length: 25 }, (_, i) => `Tema real ${i + 1}`)
const ENTRADA = [
  { nombre: 'Didáctica General', anio: 2, temas: TEMAS },
  { nombre: 'Psicología', temas: ['A', 'B', 'C'] },
]

describe('BV6 · generador de datos de ejemplo', () => {
  it('es determinístico: la misma semilla da lo mismo, otra semilla da otra cosa', () => {
    expect(generarSeguimiento('demo', ENTRADA)).toEqual(generarSeguimiento('demo', ENTRADA))
    expect(generarSeguimiento('demo', ENTRADA)).not.toEqual(generarSeguimiento('otro', ENTRADA))
  })

  it('dos cursos por materia y ocho alumnos distintos por curso', () => {
    for (const m of generarSeguimiento('demo', ENTRADA)) {
      expect(m.cursos).toHaveLength(2)
      expect(m.totalDeAlumnos).toBe(16)
      for (const c of m.cursos) {
        expect(c.alumnos).toHaveLength(8)
        expect(new Set(c.alumnos.map((a) => a.nombre)).size).toBe(8)
      }
    }
  })

  it('los nombres salen solo de las listas inventadas', () => {
    const nombres = new Set<string>(NOMBRES_DE_EJEMPLO)
    const apellidos = new Set<string>(APELLIDOS_DE_EJEMPLO)
    for (const m of generarSeguimiento('x', MATERIAS_FICTICIAS)) {
      for (const a of m.cursos.flatMap((c) => c.alumnos)) {
        const [n, ...ap] = a.nombre.split(' ')
        expect(nombres.has(n)).toBe(true)
        expect(apellidos.has(ap.join(' '))).toBe(true)
      }
    }
  })

  it('los rangos son coherentes: chips que suman los temas, prácticas y días acotados, repasar es un tema flojo', () => {
    for (const semilla of ['a', 'b', 'c', 'instituto-demo']) {
      for (const m of generarSeguimiento(semilla, ENTRADA)) {
        for (const a of m.cursos.flatMap((c) => c.alumnos)) {
          expect(a.bien + a.regular + a.flojos).toBe(a.temas.length)
          expect(a.practicas).toBeGreaterThanOrEqual(1)
          expect(a.practicas).toBeLessThanOrEqual(30)
          expect(a.ultimaVezDias).toBeGreaterThanOrEqual(0)
          expect(a.ultimaVezDias).toBeLessThanOrEqual(30)
          if (a.flojos > 0) expect(a.temas.find((t) => t.tema === a.repasar)?.nivel).toBe('flojo')
        }
        expect(m.conTemaFlojo).toBeLessThanOrEqual(m.totalDeAlumnos)
      }
    }
  })

  it('los temas son los de la materia (hasta 10, sin repetir) y los flojos del curso también', () => {
    const [didactica] = generarSeguimiento('demo', ENTRADA)
    for (const c of didactica.cursos) {
      for (const a of c.alumnos) {
        expect(a.temas).toHaveLength(10)
        for (const t of a.temas) expect(TEMAS).toContain(t.tema)
      }
      for (const t of c.temasFlojos) expect(TEMAS).toContain(t.tema)
      expect(c.temasFlojos.length).toBeLessThanOrEqual(3)
    }
    expect(elegirTemas(['x', 'x', ' y '])).toEqual(['x', 'y'])
  })

  it('siempre hay algo para mostrar: alguien con temas flojos en cada curso', () => {
    for (const semilla of ['a', 'b', 'c', 'd', 'e', 'f']) {
      for (const m of generarSeguimiento(semilla, MATERIAS_FICTICIAS)) {
        for (const c of m.cursos) expect(c.temasFlojos.length).toBeGreaterThan(0)
      }
    }
  })

  it('sin temas en la materia usa los de una ficticia, y el año sale del programa', () => {
    const [m] = generarSeguimiento('s', [{ nombre: 'Sin temario', temas: [] }])
    expect(m.cursos[0].alumnos[0].temas.length).toBeGreaterThan(0)
    expect(m.cursos[0].nombre).toBe('1.º año A')
    expect(generarSeguimiento('s', ENTRADA)[0].cursos[1].nombre).toBe('2.º año B')
  })

  it('ordena por quién necesita más ayuda por defecto, y por cada columna en los dos sentidos', () => {
    const [m] = generarSeguimiento('demo', ENTRADA)
    const alumnos = m.cursos[0].alumnos
    expect(alumnos[0].flojos).toBeGreaterThanOrEqual(alumnos[alumnos.length - 1].flojos)
    const poNombre = ordenarAlumnos(alumnos, 'alumno', 'asc').map((a) => a.nombre)
    expect(poNombre).toEqual([...poNombre].sort((a, b) => a.localeCompare(b, 'es')))
    const prac = ordenarAlumnos(alumnos, 'practicas', 'desc').map((a) => a.practicas)
    expect(prac).toEqual([...prac].sort((a, b) => b - a))
    const ult = ordenarAlumnos(alumnos, 'ultima', 'asc').map((a) => a.ultimaVezDias)
    expect(ult).toEqual([...ult].sort((a, b) => a - b))
    expect(ordenarAlumnos(alumnos, 'ayuda', 'asc')[0].flojos).toBeLessThanOrEqual(alumnos[0].flojos)
  })

  it('el orden por defecto: más temas flojos primero y, a igualdad, más días sin practicar', () => {
    const base = generarSeguimiento('demo', ENTRADA)[0].cursos[0].alumnos[0]
    const mk = (nombre: string, flojos: number, dias: number) => ({ ...base, nombre, flojos, ultimaVezDias: dias })
    const orden = ordenarAlumnos([mk('A', 0, 16), mk('B', 1, 1), mk('C', 1, 9), mk('D', 0, 2)], 'ayuda', 'desc').map((a) => a.nombre)
    expect(orden).toEqual(['C', 'B', 'A', 'D'])
  })
})
