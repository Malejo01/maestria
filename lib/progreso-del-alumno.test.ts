import { describe, expect, it } from 'vitest'
import { armarTemas, estadoDeTema, temasDeIntentos, type IntentoParaTemas } from '@/lib/alumnos-docente'
import { estadoParaElAlumno, progresoPorTema } from '@/lib/progreso-del-alumno'

function intento(parte: Partial<IntentoParaTemas> & { aciertos?: number; errores?: number }): IntentoParaTemas {
  const { aciertos = 0, errores = 0, ...resto } = parte
  const respuestas = [
    ...Array.from({ length: aciertos }, () => ({ topicName: 'Fracciones', correcta: true as boolean | null })),
    ...Array.from({ length: errores }, () => ({ topicName: 'Fracciones', correcta: false as boolean | null })),
  ]
  return {
    userId: 'a1',
    assignmentId: null,
    dia: '2026-12-01',
    temas: ['Fracciones'],
    correctas: aciertos,
    calificadas: aciertos + errores,
    respuestas,
    ...resto,
  }
}

const una = (aciertos: number, errores: number, materia = 'Matemática') => progresoPorTema([{ ...intento({ aciertos, errores }), materia }])

describe('estadoParaElAlumno', () => {
  it('traduce los estados del docente sin cambiar la regla', () => {
    expect(estadoParaElAlumno({ estado: 'dominado', calificadas: 10 })).toBe('bien')
    expect(estadoParaElAlumno({ estado: 'flojo', calificadas: 10 })).toBe('a_reforzar')
    expect(estadoParaElAlumno({ estado: 'sin_datos', calificadas: 6 })).toBe('regular')
    expect(estadoParaElAlumno({ estado: 'sin_datos', calificadas: 2 })).toBe('poco')
  })
})

describe('progresoPorTema', () => {
  it('sin intentos no hay temas', () => {
    expect(progresoPorTema([])).toEqual([])
  })

  it('coincide con la regla del docente para cualquier combinación', () => {
    for (const [a, e] of [[9, 1], [3, 3], [5, 1], [1, 1], [0, 8], [7, 0]]) {
      const doc = armarTemas(temasDeIntentos([intento({ aciertos: a, errores: e })]).get('a1') ?? [])[0]
      const alu = una(a, e)[0]
      expect(doc.estado).toBe(estadoDeTema(a, a + e))
      expect(alu.estado).toBe(estadoParaElAlumno(doc))
    }
  })

  it('bien, regular y a reforzar', () => {
    expect(una(9, 1)[0].estado).toBe('bien')
    expect(una(6, 0)[0].estado).toBe('regular')
    expect(una(2, 6)[0].estado).toBe('a_reforzar')
    expect(una(1, 1)[0].estado).toBe('poco')
  })

  it('no trae nota ni porcentaje', () => {
    const tema = una(9, 1)[0]
    expect(Object.keys(tema).sort()).toEqual(['estado', 'materia', 'origen', 'tema'])
  })

  it('cuenta de dónde sale: tareas y práctica', () => {
    const r = progresoPorTema([
      { ...intento({ aciertos: 3, errores: 0, assignmentId: 7 }), materia: 'Matemática' },
      { ...intento({ aciertos: 3, errores: 0 }), materia: 'Matemática' },
    ])
    expect(r[0].origen).toMatchObject({ tareas: 1, practicas: 1 })
  })

  it('ordena: a reforzar primero, después regular, bien y poca práctica', () => {
    const r = progresoPorTema([
      { ...intento({ aciertos: 9, errores: 1, temas: ['Bien'] , respuestas: Array.from({ length: 10 }, (_, i) => ({ topicName: 'Bien', correcta: i < 9 })) }), materia: 'M' },
      { ...intento({ temas: ['Flojo'], respuestas: Array.from({ length: 8 }, (_, i) => ({ topicName: 'Flojo', correcta: i < 2 })), correctas: 2, calificadas: 8 }), materia: 'M' },
    ])
    expect(r.map((t) => t.estado)).toEqual(['a_reforzar', 'bien'])
  })

  it('separa la misma palabra en materias distintas', () => {
    const r = progresoPorTema([
      { ...intento({ aciertos: 9, errores: 1 }), materia: 'Matemática' },
      { ...intento({ aciertos: 9, errores: 1 }), materia: 'Física' },
    ])
    expect(r.map((t) => t.materia).sort()).toEqual(['Física', 'Matemática'])
  })
})
