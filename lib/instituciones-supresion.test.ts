import { describe, expect, it } from 'vitest'
import {
  armarVistaDeCoordinacion,
  sePuedeQuitarA,
  puedeQuitar,
  sumaDeVisibles,
  rangoDeConteo,
  rangoConTope,
  UMBRAL_DE_ALUMNOS,
  temasFlojosDelCurso,
  type CursoCrudo,
  type TemaPorCursoCrudo,
} from './instituciones'

/** BG2/BJ8 · Los cursos chicos salen en rango y ningún número publicado los incluye: no hay con qué restar. */

const curso = (id: number, alumnos: number, entregas = 0, alumnosConEntrega = Math.min(alumnos, entregas)): CursoCrudo => ({
  id, curso: `Curso ${id}`, materia: 'Matemática', docente: 'Docente Ejemplo', alumnos, tareas: 1, entregas, alumnosConEntrega,
})

describe('la resta con totales: lo oculto no se despeja', () => {
  it('el total de lo visible no cambia cuando cambia el valor real de una celda oculta', () => {
    const cursosA = [curso(1, 30, 40), curso(2, 12, 15), curso(3, 3, 2)]
    const cursosB = [curso(1, 30, 40), curso(2, 12, 15), curso(3, 4, 4)]
    const a = armarVistaDeCoordinacion({ id: 1, nombre: 'X' }, cursosA, [])
    const b = armarVistaDeCoordinacion({ id: 1, nombre: 'X' }, cursosB, [])
    expect(a.totales).toEqual(b.totales)
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })

  it('restar al total real: el curso en rango no está en lo que se publica, así que no hay con qué restar (BJ8)', () => {
    // Total real de alumnos = 30 + 12 + 3 = 45. Lo que se publica es la suma de los EXACTOS (42): restarle
    // los exactos da 0, no el 3 del curso chico. Y el curso chico solo muestra su banda.
    const vista = armarVistaDeCoordinacion({ id: 1, nombre: 'X' }, [curso(1, 30, 40), curso(2, 12, 15), curso(3, 3, 2)], [])
    expect(vista.cursos[2].alumnos).toBeNull()
    expect(vista.cursos[2].enRango.alumnos).toEqual({ desde: 0, hasta: 9 })
    expect(vista.cursos[0].alumnos).toBe(30)
    expect(vista.totales.alumnos).toBe(42)
    expect(vista.totales.alumnos).not.toBe(45)
  })

  it('el total nunca incluye una celda oculta, aunque sea de un curso grande', () => {
    const vista = armarVistaDeCoordinacion({ id: 1, nombre: 'X' }, [curso(1, 30, 40), curso(2, 12, 15), curso(3, 3, 2), curso(4, 9, 9)], [])
    const visibles = vista.cursos.map((c) => c.alumnos).filter((n): n is number => n !== null)
    expect(vista.totales.alumnos).toBe(visibles.reduce((a, b) => a + b, 0))
    expect(sumaDeVisibles(vista.cursos.map((c) => c.alumnos))).toBe(vista.totales.alumnos)
  })

  it('sin nada visible el total es null, no 0', () => {
    expect(sumaDeVisibles([null, null])).toBeNull()
    const vista = armarVistaDeCoordinacion({ id: 1, nombre: 'X' }, [curso(1, 2, 2)], [])
    expect(vista.totales).toEqual({ alumnos: null, entregas: null })
  })

  it('dos cursos chicos en la misma columna salen en rango y no se arrastran a los grandes (BJ8)', () => {
    const vista = armarVistaDeCoordinacion({ id: 1, nombre: 'X' }, [curso(1, 30, 40), curso(2, 3, 3), curso(3, 4, 4)], [])
    expect(vista.cursos.map((c) => c.alumnos)).toEqual([30, null, null])
    expect(vista.cursos.map((c) => c.enRango.alumnos)).toEqual([undefined, { desde: 0, hasta: 9 }, { desde: 0, hasta: 9 }])
    expect(vista.totales.alumnos).toBe(30)
  })

  it('un curso con muchos alumnos pero pocos que entregaron muestra sus entregas en rango; sus alumnos, exactos (BJ8)', () => {
    const vista = armarVistaDeCoordinacion({ id: 1, nombre: 'X' }, [curso(1, 30, 40, 25), curso(2, 20, 15, 2), curso(3, 12, 14, 10)], [])
    expect(vista.cursos[1].alumnos).toBe(20)
    expect(vista.cursos[1].entregas).toBeNull()
    expect(vista.cursos[1].enRango.entregas).toEqual({ desde: 10, hasta: null, conTope: true })
    expect(vista.totales.entregas).toBe(54)
  })

  it('la banda es la misma para todos los valores de la banda: no dice dónde cae adentro', () => {
    const a = armarVistaDeCoordinacion({ id: 1, nombre: 'X' }, [curso(1, 30, 40), curso(2, 1, 0)], [])
    const b = armarVistaDeCoordinacion({ id: 1, nombre: 'X' }, [curso(1, 30, 40), curso(2, 4, 4)], [])
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })
})

describe('rangos', () => {
  it('rangoDeConteo: bandas de 10 desde 0, con los dos bordes incluidos', () => {
    expect(rangoDeConteo(0)).toEqual({ desde: 0, hasta: 9 })
    expect(rangoDeConteo(4)).toEqual({ desde: 0, hasta: 9 })
    expect(rangoDeConteo(9)).toEqual({ desde: 0, hasta: 9 })
    expect(rangoDeConteo(10)).toEqual({ desde: 10, hasta: 19 })
    expect(rangoDeConteo(-3)).toEqual({ desde: 0, hasta: 9 })
    expect(rangoDeConteo(Number.NaN)).toEqual({ desde: 0, hasta: 9 })
  })

  it('rangoConTope: «menos de 10» o «10 o más»; la frontera se cruza una sola vez, sin bandas intermedias', () => {
    expect(rangoConTope(0)).toEqual({ desde: 0, hasta: 9, conTope: true })
    expect(rangoConTope(9)).toEqual({ desde: 0, hasta: 9, conTope: true })
    expect(rangoConTope(10)).toEqual({ desde: 10, hasta: null, conTope: true })
    expect(rangoConTope(400)).toEqual({ desde: 10, hasta: null, conTope: true })
    expect(rangoConTope(Number.NaN)).toEqual({ desde: 0, hasta: 9, conTope: true })
  })

  it('entregas de un curso chico: de 10 a 400 no se distingue (sin deducir el 10 comparando días)', () => {
    const e = (n: number) => armarVistaDeCoordinacion({ id: 1, nombre: 'X' }, [curso(1, 30, 40), curso(2, 3, n, 2)], []).cursos[1].enRango.entregas
    expect(e(10)).toEqual(e(400))
    expect(e(9)).toEqual(e(0))
    expect(e(10)).not.toEqual(e(9))
  })

  it('un curso de menos de UMBRAL_DE_ALUMNOS nunca sale exacto en la vista', () => {
    for (let n = 0; n < UMBRAL_DE_ALUMNOS; n++) {
      const v = armarVistaDeCoordinacion({ id: 1, nombre: 'X' }, [curso(1, 30, 40), curso(2, n, n)], [])
      const chico = v.cursos[1]
      expect(chico.alumnos).toBeNull()
      expect(chico.entregas).toBeNull()
      expect(chico.temasFlojos).toBeNull()
      expect(chico.enRango.alumnos).toBeDefined()
    }
  })
})

describe('temas flojos por curso', () => {
  const t = (cursoId: number, tema: string, alumnos: number, respuestas: number, correctas: number): TemaPorCursoCrudo => ({ cursoId, tema, alumnos, respuestas, correctas })

  it('solo temas de al menos 5 alumnos y con menos de 60 % de aciertos', () => {
    const datos = [t(1, 'Funciones', 8, 40, 10), t(1, 'Vectores', 4, 40, 4), t(1, 'Límites', 9, 40, 38), t(2, 'Otro', 9, 10, 1)]
    expect(temasFlojosDelCurso(1, datos).map((x) => x.tema)).toEqual(['Funciones'])
  })

  it('la celda de temas de un curso chico se oculta y no muestra ni los nombres', () => {
    const cursos = [curso(1, 28, 30), curso(2, 3, 2)]
    const vista = armarVistaDeCoordinacion({ id: 1, nombre: 'X' }, cursos, [], [t(1, 'Funciones', 9, 40, 10), t(2, 'Secreto', 3, 9, 1)])
    expect(vista.cursos[1].temasFlojos).toBeNull()
    expect(JSON.stringify(vista)).not.toContain('Secreto')
  })

  it('el curso visible muestra cantidad y hasta 3 nombres', () => {
    const cursos = [curso(1, 28, 30), curso(2, 20, 20)]
    const datos = ['A', 'B', 'C', 'D'].map((n, i) => t(1, n, 9, 40, 10 + i))
    const vista = armarVistaDeCoordinacion({ id: 1, nombre: 'X' }, cursos, [], datos, true)
    const celda = vista.cursos.find((c) => c.id === 1)!.temasFlojos
    expect(celda?.cantidad).toBe(4)
    expect(celda?.nombres).toHaveLength(3)
  })

  it('la vista nunca tiene campos de personas', () => {
    const vista = armarVistaDeCoordinacion({ id: 1, nombre: 'X' }, [curso(1, 28, 30)], [], [t(1, 'Funciones', 9, 40, 10)])
    for (const prohibida of ['userId', 'user_id', 'displayName', 'email', 'selected']) expect(JSON.stringify(vista)).not.toContain(prohibida)
  })
})

describe('quién puede quitar', () => {
  it('solo la coordinación', () => {
    expect(puedeQuitar('coordinacion')).toBe(true)
    expect(puedeQuitar('docente')).toBe(false)
    expect(puedeQuitar(null)).toBe(false)
    expect(puedeQuitar(undefined)).toBe(false)
  })

  it('y solo a un docente que no es ella misma', () => {
    const yo = { userId: 'c1', rol: 'coordinacion' as const }
    expect(sePuedeQuitarA(yo, { userId: 'd1', rol: 'docente' })).toBe(true)
    expect(sePuedeQuitarA(yo, { userId: 'c1', rol: 'coordinacion' })).toBe(false)
    expect(sePuedeQuitarA(yo, { userId: 'c2', rol: 'coordinacion' })).toBe(false)
    expect(sePuedeQuitarA(yo, null)).toBe(false)
    expect(sePuedeQuitarA({ userId: 'd1', rol: 'docente' }, { userId: 'd2', rol: 'docente' })).toBe(false)
    expect(sePuedeQuitarA({ userId: 'x', rol: null }, { userId: 'd2', rol: 'docente' })).toBe(false)
  })
})
