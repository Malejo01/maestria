import { describe, expect, it } from 'vitest'
import {
  armarVistaDeCoordinacion,
  grillaDeCursos,
  sePuedeQuitarA,
  puedeQuitar,
  sumaDeVisibles,
  suprimirComplementarias,
  temasFlojosDelCurso,
  type CursoCrudo,
  type TemaPorCursoCrudo,
} from './instituciones'

/** BG2 · La supresión complementaria: nadie puede despejar una celda oculta por resta ni con el total. */

const curso = (id: number, alumnos: number, entregas = 0, alumnosConEntrega = Math.min(alumnos, entregas)): CursoCrudo => ({
  id, curso: `Curso ${id}`, materia: 'Matemática', docente: 'Docente Ejemplo', alumnos, tareas: 1, entregas, alumnosConEntrega,
})

/** Cuántas celdas ocultas tiene cada fila y cada columna. */
function ocultasPorLinea(ocultas: boolean[][]) {
  const filas = ocultas.map((f) => f.filter(Boolean).length)
  const columnas = (ocultas[0] ?? []).map((_, c) => ocultas.filter((f) => f[c]).length)
  return { filas, columnas }
}

describe('suprimirComplementarias', () => {
  it('sin celdas ocultas por el umbral, no oculta nada', () => {
    const ocultas = suprimirComplementarias([[8, 9], [10, 11]], [[false, false], [false, false]])
    expect(ocultas).toEqual([[false, false], [false, false]])
  })

  it('una sola oculta en la columna: se oculta también la de menor valor de esa columna', () => {
    // Columna 0: 12 (oculta por umbral), 30, 7. Sola, se despejaría con el total (49 - 30 - 7).
    const valores = [[3], [30], [7]]
    const primarias = [[true], [false], [false]]
    const ocultas = suprimirComplementarias(valores, primarias)
    // Se oculta además la fila 2 (valor 7, el menor visible); la de 30 queda a la vista.
    expect(ocultas.map((f) => f[0])).toEqual([true, false, true])
  })

  it('con una sola oculta en la fila, también oculta otra de esa fila', () => {
    const ocultas = suprimirComplementarias([[2, 40, 50]], [[true, false, false]])
    expect(ocultas[0].filter(Boolean)).toHaveLength(2)
    expect(ocultas[0][0]).toBe(true)
    expect(ocultas[0][1]).toBe(true) // 40 < 50
  })

  it('con dos ocultas en la línea, no hace falta ocultar más', () => {
    const valores = [[1, 9], [2, 9], [30, 9]]
    const primarias = [[true, false], [true, false], [false, false]]
    const ocultas = suprimirComplementarias(valores, primarias)
    expect(ocultas.map((f) => f[0])).toEqual([true, true, false])
    // Pero la fila 2 (30, 9) no tiene ocultas y las filas 0 y 1 sí tienen una: se completan.
    expect(ocultas[0]).toEqual([true, true])
    expect(ocultas[1]).toEqual([true, true])
  })

  it('en cascada: ocultar una para completar una columna puede obligar a completar otra línea', () => {
    const valores = [[3, 10, 20], [40, 50, 60], [41, 51, 61]]
    const primarias = [[true, true, true], [false, false, false], [false, false, false]]
    const ocultas = suprimirComplementarias(valores, primarias)
    const { filas, columnas } = ocultasPorLinea(ocultas)
    for (const n of [...filas, ...columnas]) expect(n).not.toBe(1)
    // Las tres columnas tenían una sola oculta: se ocultó el menor (fila 1) en todas; las filas 0 y 1 quedan con 3 y 3.
    expect(ocultas[1]).toEqual([true, true, true])
    expect(ocultas[2]).toEqual([false, false, false])
  })

  it('prefiere ocultar un valor positivo antes que un cero (un cero se adivina)', () => {
    const valores = [[2], [0], [9]]
    const ocultas = suprimirComplementarias(valores, [[true], [false], [false]])
    expect(ocultas.map((f) => f[0])).toEqual([true, false, true])
  })

  it('si solo hay ceros, igual oculta uno (la regla manda)', () => {
    const ocultas = suprimirComplementarias([[2], [0], [0]], [[true], [false], [false]])
    expect(ocultas.map((f) => f[0])).toEqual([true, true, false])
  })

  it('una línea de una sola celda oculta no se puede completar y no rompe', () => {
    expect(suprimirComplementarias([[1]], [[true]])).toEqual([[true]])
    expect(suprimirComplementarias([], [])).toEqual([])
  })

  it('es idempotente y nunca des-oculta una celda primaria', () => {
    const valores = [[3, 10, 20], [40, 50, 60], [41, 51, 61], [5, 6, 7]]
    const primarias = [[true, false, false], [false, true, false], [false, false, false], [false, false, true]]
    const una = suprimirComplementarias(valores, primarias)
    const dos = suprimirComplementarias(valores, una)
    expect(dos).toEqual(una)
    primarias.forEach((fila, f) => fila.forEach((p, c) => p && expect(una[f][c]).toBe(true)))
  })

  it('propiedad: tras suprimir, ninguna fila ni columna queda con exactamente una oculta (grillas al azar)', () => {
    let semilla = 12345
    const azar = () => {
      semilla = (semilla * 1103515245 + 12345) % 2147483648
      return semilla / 2147483648
    }
    for (let vuelta = 0; vuelta < 300; vuelta++) {
      const filas = 1 + Math.floor(azar() * 7)
      const columnas = 2 + Math.floor(azar() * 4)
      const valores = Array.from({ length: filas }, () => Array.from({ length: columnas }, () => Math.floor(azar() * 40)))
      const primarias = Array.from({ length: filas }, () => Array.from({ length: columnas }, () => azar() < 0.2))
      const ocultas = suprimirComplementarias(valores, primarias)
      const { filas: porFila, columnas: porColumna } = ocultasPorLinea(ocultas)
      for (const n of porFila) if (columnas > 1) expect(n).not.toBe(1)
      for (const n of porColumna) if (filas > 1) expect(n).not.toBe(1)
    }
  })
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

  it('restar al total real lo que se ve deja DOS incógnitas, no una', () => {
    // Total real de alumnos de la columna = 30 + 12 + 3 = 45. Si se publicara ese total, 45 - 30 - 12 = 3.
    // Con la supresión, el curso 3 (primaria) arrastra al menos a otro de la columna: nunca queda UNA sola incógnita.
    const cursos = [curso(1, 30, 40), curso(2, 12, 15), curso(3, 3, 2)]
    const { ocultas } = grillaDeCursos(cursos, [])
    const incognitas = ocultas.filter((f) => f[0]).length
    expect(incognitas).toBeGreaterThanOrEqual(2)
    const vista = armarVistaDeCoordinacion({ id: 1, nombre: 'X' }, cursos, [])
    expect(vista.cursos[2].alumnos).toBeNull()
    expect(vista.cursos[1].alumnos).toBeNull()
    // Lo que se publica como total es la suma de lo visible (nunca 45).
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

  it('dos cursos chicos en la misma columna se protegen entre sí en esa columna', () => {
    const { ocultas } = grillaDeCursos([curso(1, 30, 40), curso(2, 3, 3), curso(3, 4, 4)], [])
    expect(ocultas.map((f) => f[0])).toEqual([false, true, true])
  })

  it('un curso con muchos alumnos pero pocos que entregaron oculta sus entregas y arrastra a otro de la columna', () => {
    // Curso 2: 20 alumnos, entregaron 2 (pocos): entregas ocultas. Sola en la columna, oculta también el menor visible.
    const cursos = [curso(1, 30, 40, 25), curso(2, 20, 5, 2), curso(3, 12, 14, 10)]
    const { ocultas } = grillaDeCursos(cursos, [])
    expect(ocultas.map((f) => f[1])).toEqual([false, true, true])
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
    const vista = armarVistaDeCoordinacion({ id: 1, nombre: 'X' }, cursos, [], datos)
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
