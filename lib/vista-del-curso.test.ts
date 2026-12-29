import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { CONSENTIMIENTO_CURSO_VERSION } from './cursos-institucion'
import { aplanarPorTema, armarAlumnoDelCurso, ordenarAlumnosDelCurso, filtrarAlumnosDelCurso, armarVistaDelCurso, temasParaReforzar, cursoPorUnidad, temasPorUnidad, unidadesDelTemario, type AlumnoDelCurso, type AlumnoDelCursoCrudo, type UnidadDelCurso } from './vista-del-curso'

const TEMARIO: UnidadDelCurso[] = [{ nombre: 'Unidad 1: Límites y derivadas', temas: ['Límites', 'Derivadas'] }]
const curso = { id: 4, nombre: 'Análisis I', programa: 'Análisis Matemático' }

function alumno(n: number, sobre: Partial<AlumnoDelCursoCrudo> = {}): AlumnoDelCursoCrudo {
  return {
    materiaId: n,
    nombre: `Alumno ${n}`,
    practicas: 2,
    tramo: 'esta_semana',
    porTema: [],
    compartir: true,
    compartidoEn: '2026-12-10T10:00:00.000Z',
    retiradoEn: null,
    version: CONSENTIMIENTO_CURSO_VERSION,
    ...sobre,
  }
}
/** `total` respuestas en «Límites», todas mal (flojo). */
const flojoEn = (tema: string, total: number) => [{ tema, correctas: 0, total }]
const bienEn = (tema: string, total: number) => [{ tema, correctas: total, total }]

describe('BZ3 · armarVistaDelCurso', () => {
  it('cuenta solo «N comparten» y no trae nada más del curso', () => {
    const v = armarVistaDelCurso(curso, TEMARIO, [alumno(1), alumno(2)])
    expect(v.comparten).toBe(2)
    expect(Object.keys(v).sort()).toEqual(['alumnos', 'comparten', 'curso', 'cursoId', 'programa', 'unidades'])
    expect(Object.keys(v.alumnos[0]).sort()).toEqual(['bien', 'flojos', 'materiaId', 'nombre', 'practicas', 'regular', 'sinDatos', 'temas', 'tramo']) // L55 (C671): `sinDatos` sale de restar los temas ya listados
  })

  it('retirar el consentimiento lo saca de la vista', () => {
    const v = armarVistaDelCurso(curso, TEMARIO, [alumno(1), alumno(2, { retiradoEn: '2026-12-12T10:00:00.000Z' }), alumno(3, { compartir: false })])
    expect(v.alumnos.map((a) => a.materiaId)).toEqual([1])
    expect(v.comparten).toBe(1)
  })

  it('volver a compartir después de retirar lo vuelve a mostrar', () => {
    const v = armarVistaDelCurso(curso, TEMARIO, [alumno(1, { compartidoEn: '2026-12-14T10:00:00.000Z', retiradoEn: '2026-12-12T10:00:00.000Z' })])
    expect(v.comparten).toBe(1)
  })

  it('un «sí» con versión vieja del texto (o sin versión) no aparece', () => {
    const v = armarVistaDelCurso(curso, TEMARIO, [alumno(1, { version: 'curso-2026-01-v0' }), alumno(2, { version: null }), alumno(3)])
    expect(v.alumnos.map((a) => a.materiaId)).toEqual([3])
  })

  it('el nivel por tema sale como en la materia del alumno y los temas sin datos no se listan', () => {
    const v = armarVistaDelCurso(curso, TEMARIO, [alumno(1, { porTema: [{ tema: 'Límites', correctas: 4, total: 5 }] })])
    expect(v.alumnos[0].temas).toEqual([{ tema: 'Límites', nivel: 'bien', unidad: 'Unidad 1: Límites y derivadas', unidadOrden: 1 }])
    expect(v.alumnos[0]).toMatchObject({ bien: 1, regular: 0, flojos: 0 })
    const regular = armarVistaDelCurso(curso, TEMARIO, [alumno(1, { porTema: [{ tema: 'Límites', correctas: 1, total: 2 }, { tema: 'Derivadas', correctas: 0, total: 3 }] })])
    expect(regular.alumnos[0].temas).toEqual([{ tema: 'Límites', nivel: 'regular', unidad: 'Unidad 1: Límites y derivadas', unidadOrden: 1 }, { tema: 'Derivadas', nivel: 'flojo', unidad: 'Unidad 1: Límites y derivadas', unidadOrden: 1 }])
  })

  it('el tramo de actividad pasa tal cual y nunca viene una fecha', () => {
    const v = armarVistaDelCurso(curso, TEMARIO, [alumno(1, { tramo: '1_2_semanas' })])
    expect(v.alumnos[0].tramo).toBe('1_2_semanas')
    expect(JSON.stringify(v)).not.toMatch(/\d{4}-\d{2}-\d{2}/)
  })

  it('ordena por nombre', () => {
    const v = armarVistaDelCurso(curso, TEMARIO, [alumno(1, { nombre: 'Zoe' }), alumno(2, { nombre: 'Ana' })])
    expect(v.alumnos.map((a) => a.nombre)).toEqual(['Ana', 'Zoe'])
  })
})

describe('BZ3 · «Temas para reforzar» y sus bordes', () => {
  const con = (n: number, respuestas: number) => Array.from({ length: n }, (_, i) => alumno(i + 1, { porTema: flojoEn('Límites', respuestas) }))

  it('con 4 que comparten, la clave no viene; con 5, sí', () => {
    expect('temasParaReforzar' in armarVistaDelCurso(curso, TEMARIO, con(4, 3))).toBe(false)
    expect(armarVistaDelCurso(curso, TEMARIO, con(5, 3)).temasParaReforzar).toEqual([{ tema: 'Límites', unidad: 'Unidad 1: Límites y derivadas', unidadOrden: 1 }])
  })

  it('con 2 respuestas por alumno no cuenta; con 3, sí', () => {
    expect('temasParaReforzar' in armarVistaDelCurso(curso, TEMARIO, con(5, 2))).toBe(false)
    expect(armarVistaDelCurso(curso, TEMARIO, con(5, 3)).temasParaReforzar).toEqual([{ tema: 'Límites', unidad: 'Unidad 1: Límites y derivadas', unidadOrden: 1 }])
  })

  it('un tema entra solo si son 5 los que tienen 3 o más respuestas en él (6 comparten, 4 con datos: no)', () => {
    const alumnos = [...con(4, 3), alumno(5), alumno(6)]
    expect('temasParaReforzar' in armarVistaDelCurso(curso, TEMARIO, alumnos)).toBe(false)
  })

  it('quien retiró el consentimiento no cuenta para el umbral: 5 con uno retirado son 4', () => {
    const alumnos = [...con(4, 3), alumno(5, { porTema: flojoEn('Límites', 3), retiradoEn: '2026-12-12T10:00:00.000Z' })]
    expect('temasParaReforzar' in armarVistaDelCurso(curso, TEMARIO, alumnos)).toBe(false)
  })

  it('no es «para reforzar» si la mitad o más está bien', () => {
    const alumnos = [1, 2, 3].map((n) => alumno(n, { porTema: bienEn('Límites', 3) })).concat([4, 5].map((n) => alumno(n, { porTema: flojoEn('Límites', 3) })))
    expect(temasParaReforzar(TEMARIO, alumnos)).toBeNull()
  })

  it('hasta 5 temas, los más flojos primero, sin cantidades', () => {
    const temas = ['A', 'B', 'C', 'D', 'E', 'F', 'G']
    const unidades = [{ nombre: 'Uno', temas }]
    const alumnos = Array.from({ length: 5 }, (_, i) => alumno(i + 1, { porTema: temas.map((t) => ({ tema: t, correctas: 0, total: 3 })) }))
    const r = temasParaReforzar(unidades, alumnos)
    expect(r).toHaveLength(5)
    expect(r?.every((t) => typeof t.tema === 'string' && t.unidad === 'Unidad 1: Uno')).toBe(true)
  })
})

describe('CG4 · por unidad', () => {
  const tres: UnidadDelCurso[] = [
    { nombre: 'Unidad 1: Funciones', temas: ['Dominio', 'Gráficos'] },
    { nombre: 'Unidad 2: Ecuaciones', temas: ['Lineales', 'Cuadráticas'] },
    { nombre: 'Unidad 3: Límites', temas: ['Continuidad'] },
  ]

  it('temario de 3 unidades y un alumno con datos en 2: dos grupos en el orden del programa, sin las vacías', () => {
    const a = armarAlumnoDelCurso(tres, alumno(1, { porTema: [...bienEn('Dominio', 3), ...flojoEn('Cuadráticas', 3), ...flojoEn('Lineales', 3)] }))
    const grupos = temasPorUnidad(a.temas)
    expect(grupos.map((g) => g.unidad)).toEqual(['Unidad 1: Funciones', 'Unidad 2: Ecuaciones'])
    expect(grupos[1].temas.map((t) => t.tema)).toEqual(['Lineales', 'Cuadráticas'])
    expect(a).toMatchObject({ bien: 1, flojos: 2, regular: 0 })
  })

  it('un tema con el mismo nombre en dos unidades: aparece en las dos con el mismo nivel; en «para reforzar», una sola vez con la primera unidad', () => {
    const rep: UnidadDelCurso[] = [{ nombre: 'Uno', temas: ['Vectores'] }, { nombre: 'Dos', temas: ['Vectores'] }]
    const a = armarAlumnoDelCurso(rep, alumno(1, { porTema: flojoEn('Vectores', 3) }))
    expect(a.temas.map((t) => [t.unidadOrden, t.nivel])).toEqual([[1, 'flojo'], [2, 'flojo']])
    const alumnos = Array.from({ length: 5 }, (_, i) => alumno(i + 1, { porTema: flojoEn('Vectores', 3) }))
    expect(temasParaReforzar(rep, alumnos)).toEqual([{ tema: 'Vectores', unidad: 'Unidad 1: Uno', unidadOrden: 1 }])
  })

  it('«para reforzar» nombra la unidad de cada tema, con los mismos umbrales', () => {
    const alumnos = Array.from({ length: 5 }, (_, i) => alumno(i + 1, { porTema: [...flojoEn('Lineales', 3), ...bienEn('Dominio', 3), ...flojoEn('Continuidad', 2)] }))
    expect(temasParaReforzar(tres, alumnos)).toEqual([{ tema: 'Lineales', unidad: 'Unidad 2: Ecuaciones', unidadOrden: 2 }])
  })

  it('la vista no trae ningún número nuevo por unidad: de las unidades, solo posición y título', () => {
    const v = armarVistaDelCurso(curso, tres, [alumno(1, { porTema: bienEn('Dominio', 3) })])
    expect(Object.keys(v).sort()).toEqual(['alumnos', 'comparten', 'curso', 'cursoId', 'programa', 'unidades'])
    expect(Object.keys(v.alumnos[0]).sort()).toEqual(['bien', 'flojos', 'materiaId', 'nombre', 'practicas', 'regular', 'sinDatos', 'temas', 'tramo']) // L55 (C671): `sinDatos` sale de restar los temas ya listados
  })

  it('unidadesDelTemario: conserva el orden y tolera basura', () => {
    expect(unidadesDelTemario([{ name: 'A', topics: [{ name: 'x' }, { name: 3 }] }, null, { topics: 'no' }])).toEqual([
      { nombre: 'A', temas: ['x'] },
      { nombre: '', temas: [] },
      { nombre: '', temas: [] },
    ])
    expect(unidadesDelTemario(null)).toEqual([])
  })
})

describe('BZ3 · aplanarPorTema', () => {
  it('aplana los arrays de varios resultados y descarta lo que no sirve', () => {
    expect(aplanarPorTema([[{ tema: 'A', correctas: 1, total: 2 }], [{ tema: 'B', correctas: 2, total: 2 }, 5, null, { tema: 3 }]])).toEqual([
      { tema: 'A', correctas: 1, total: 2 },
      { tema: 'B', correctas: 2, total: 2 },
    ])
    expect(aplanarPorTema(null)).toEqual([])
    expect(aplanarPorTema([[{ tema: 'A', correctas: -5, total: 'x' }]])).toEqual([{ tema: 'A', correctas: 0, total: 0 }])
  })
})

describe('CJ3 · el curso por unidad', () => {
  const tres: UnidadDelCurso[] = [
    { nombre: 'Unidad 1: Funciones', temas: ['Dominio', 'Gráficos'] },
    { nombre: 'Unidad 2: Ecuaciones', temas: ['Lineales', 'Cuadráticas'] },
    { nombre: 'Unidad 3: Límites', temas: ['Continuidad'] },
  ]
  const unidades = tres.map((u, i) => ({ orden: i + 1, titulo: u.nombre }))
  const filas = (porTemas: ReturnType<typeof flojoEn>[]) => porTemas.map((p, i) => armarAlumnoDelCurso(tres, alumno(i + 1, { porTema: p })))

  it('la vista trae solo posición y título de cada unidad, en el orden del programa', () => {
    const v = armarVistaDelCurso(curso, tres, [alumno(1)])
    expect(v.unidades).toEqual([{ orden: 1, titulo: 'Unidad 1: Funciones' }, { orden: 2, titulo: 'Unidad 2: Ecuaciones' }, { orden: 3, titulo: 'Unidad 3: Límites' }])
  })

  it('6 que comparten y 3 unidades: 3 líneas en el orden del programa, con cuántos la practicaron y cuántos tienen algún flojo', () => {
    const base = [...bienEn('Dominio', 3), ...bienEn('Lineales', 3), ...bienEn('Continuidad', 3)]
    const r = cursoPorUnidad(unidades, filas([
      [...flojoEn('Dominio', 3), ...bienEn('Lineales', 3), ...bienEn('Continuidad', 3)],
      [...bienEn('Dominio', 3), ...flojoEn('Lineales', 3), ...flojoEn('Cuadráticas', 3), ...bienEn('Continuidad', 3)],
      base, base, base, [...base, ...flojoEn('Gráficos', 3)],
    ]))
    expect(r?.lineas.map((l) => [l.orden, l.practicaron, l.conFlojo])).toEqual([[1, 6, 2], [2, 6, 1], [3, 6, 0]])
    expect(r?.conPocos).toEqual([])
  })

  it('una unidad con 4 que la practicaron va a «menos de 5», sin números; con 0, también', () => {
    const r = cursoPorUnidad(unidades, filas(Array.from({ length: 6 }, (_, i) => (i < 4 ? [...bienEn('Dominio', 3), ...flojoEn('Lineales', 3)] : bienEn('Dominio', 3)))))
    expect(r?.lineas.map((l) => l.orden)).toEqual([1])
    expect(r?.conPocos).toEqual(['Unidad 2: Ecuaciones', 'Unidad 3: Límites'])
  })

  it('con 4 que comparten no hay sección; con 5, sí', () => {
    expect(cursoPorUnidad(unidades, filas(Array.from({ length: 4 }, () => bienEn('Dominio', 3))))).toBeNull()
    expect(cursoPorUnidad(unidades, filas(Array.from({ length: 5 }, () => bienEn('Dominio', 3))))).not.toBeNull()
  })

  it('«la practicaron» es al menos un tema con nivel: sin respuestas suficientes no cuenta', () => {
    const r = cursoPorUnidad(unidades, filas(Array.from({ length: 5 }, () => [...bienEn('Dominio', 3), ...[{ tema: 'Lineales', correctas: 0, total: 0 }]])))
    expect(r?.lineas.map((l) => l.orden)).toEqual([1])
    expect(r?.conPocos).toContain('Unidad 2: Ecuaciones')
  })

  it('equivale a contar con temasPorUnidad las filas que tienen esa unidad', () => {
    const alumnos = filas([
      [...flojoEn('Dominio', 3), ...bienEn('Lineales', 3)], [...bienEn('Dominio', 3)], [...flojoEn('Lineales', 3)],
      [...bienEn('Dominio', 3), ...flojoEn('Lineales', 3)], [...bienEn('Lineales', 3)], [...flojoEn('Gráficos', 3), ...bienEn('Lineales', 3)],
    ])
    const r = cursoPorUnidad(unidades, alumnos)
    for (const l of r?.lineas ?? []) {
      const grupos = alumnos.map((a) => temasPorUnidad(a.temas).find((g) => g.unidadOrden === l.orden)).filter(Boolean)
      expect(l.practicaron).toBe(grupos.length)
      expect(l.conFlojo).toBe(grupos.filter((g) => g!.temas.some((t) => t.nivel === 'flojo')).length)
    }
    expect(r?.lineas.length).toBeGreaterThan(0)
  })

  it('privacidad: la alumna no importa la función, y la vista que ella lee no pasa por ella', () => {
    const fuente = (f: string) => readFileSync(path.resolve(__dirname, '..', f), 'utf8')
    expect(fuente('components/autodidacta/compartir-con-el-docente.tsx')).not.toMatch(/cursoPorUnidad/)
    expect(fuente('lib/cursos-institucion-server.ts')).not.toMatch(/cursoPorUnidad/)
  })
})

describe('CM2 · ordenarAlumnosDelCurso', () => {
  const fila = (materiaId: number, nombre: string, flojos: number, tramo: AlumnoDelCurso['tramo']): AlumnoDelCurso => ({ materiaId, nombre, practicas: 3, tramo, bien: 0, regular: 0, flojos, temas: [] })
  const A = [fila(1, 'Dora', 2, 'esta_semana'), fila(2, 'Ana', 0, 'sin_actividad'), fila(3, 'Carla', 2, 'mas_de_2'), fila(4, 'Beto', 1, '1_2_semanas')]
  const nombres = (l: readonly AlumnoDelCurso[]) => l.map((a) => a.nombre)

  it('nombre: igual que el servidor', () => {
    expect(nombres(ordenarAlumnosDelCurso(A, 'nombre'))).toEqual(['Ana', 'Beto', 'Carla', 'Dora'])
  })
  it('más temas flojos primero; a igual cantidad, menos actividad primero', () => {
    expect(nombres(ordenarAlumnosDelCurso(A, 'flojos'))).toEqual(['Carla', 'Dora', 'Beto', 'Ana'])
  })
  it('menos actividad primero: de «Sin actividad» a «Esta semana»', () => {
    expect(nombres(ordenarAlumnosDelCurso(A, 'actividad'))).toEqual(['Ana', 'Carla', 'Beto', 'Dora'])
  })
  it('a igualdad total gana el nombre y después la materia; no muta la entrada', () => {
    const iguales = [fila(9, 'Zoe', 1, 'esta_semana'), fila(8, 'Ana', 1, 'esta_semana'), fila(7, 'Ana', 1, 'esta_semana')]
    const copia = [...iguales]
    expect(ordenarAlumnosDelCurso(iguales, 'flojos').map((a) => a.materiaId)).toEqual([7, 8, 9])
    expect(ordenarAlumnosDelCurso(iguales, 'actividad').map((a) => a.materiaId)).toEqual([7, 8, 9])
    expect(iguales).toEqual(copia)
  })
})

describe('CN2 · filtrarAlumnosDelCurso', () => {
  const fila = (materiaId: number, nombre: string): AlumnoDelCurso => ({ materiaId, nombre, practicas: 3, tramo: 'esta_semana', bien: 0, regular: 0, flojos: 0, temas: [] })
  const A = [fila(1, 'Zoe Pérez'), fila(2, 'María José Gómez'), fila(3, 'Ana Josefina'), fila(4, '')]
  const ids = (l: readonly AlumnoDelCurso[]) => l.map((a) => a.materiaId)

  it('«maria» encuentra a «María José»', () => {
    expect(ids(filtrarAlumnosDelCurso(A, 'maria'))).toEqual([2])
  })
  it('«JOSE» también, por parte del nombre y sin tildes ni mayúsculas', () => {
    expect(ids(filtrarAlumnosDelCurso(A, 'JOSE'))).toEqual([2, 3])
    expect(ids(filtrarAlumnosDelCurso(A, 'perez'))).toEqual([1])
  })
  it('vacío o solo espacios devuelve todo', () => {
    expect(ids(filtrarAlumnosDelCurso(A, ''))).toEqual([1, 2, 3, 4])
    expect(ids(filtrarAlumnosDelCurso(A, '   '))).toEqual([1, 2, 3, 4])
  })
  it('sin coincidencias devuelve vacío', () => {
    expect(filtrarAlumnosDelCurso(A, 'xyz')).toEqual([])
  })
  it('mantiene el orden que recibe y no muta la entrada', () => {
    const copia = [...A]
    expect(ids(filtrarAlumnosDelCurso([A[2], A[1]], 'jos'))).toEqual([3, 2])
    filtrarAlumnosDelCurso(A, 'jos')
    expect(A).toEqual(copia)
  })
})
