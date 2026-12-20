import { describe, expect, it } from 'vitest'
import { CONSENTIMIENTO_CURSO_VERSION } from './cursos-institucion'
import { aplanarPorTema, armarVistaDelCurso, temasParaReforzar, type AlumnoDelCursoCrudo } from './vista-del-curso'

const TEMARIO = ['Límites', 'Derivadas']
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
    expect(Object.keys(v).sort()).toEqual(['alumnos', 'comparten', 'curso', 'cursoId', 'programa'])
    expect(Object.keys(v.alumnos[0]).sort()).toEqual(['bien', 'flojos', 'materiaId', 'nombre', 'practicas', 'regular', 'temas', 'tramo'])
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
    expect(v.alumnos[0].temas).toEqual([{ tema: 'Límites', nivel: 'bien' }])
    expect(v.alumnos[0]).toMatchObject({ bien: 1, regular: 0, flojos: 0 })
    const regular = armarVistaDelCurso(curso, TEMARIO, [alumno(1, { porTema: [{ tema: 'Límites', correctas: 1, total: 2 }, { tema: 'Derivadas', correctas: 0, total: 3 }] })])
    expect(regular.alumnos[0].temas).toEqual([{ tema: 'Límites', nivel: 'regular' }, { tema: 'Derivadas', nivel: 'flojo' }])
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
    expect(armarVistaDelCurso(curso, TEMARIO, con(5, 3)).temasParaReforzar).toEqual(['Límites'])
  })

  it('con 2 respuestas por alumno no cuenta; con 3, sí', () => {
    expect('temasParaReforzar' in armarVistaDelCurso(curso, TEMARIO, con(5, 2))).toBe(false)
    expect(armarVistaDelCurso(curso, TEMARIO, con(5, 3)).temasParaReforzar).toEqual(['Límites'])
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
    const alumnos = Array.from({ length: 5 }, (_, i) => alumno(i + 1, { porTema: temas.map((t) => ({ tema: t, correctas: 0, total: 3 })) }))
    const r = temasParaReforzar(temas, alumnos)
    expect(r).toHaveLength(5)
    expect(r?.every((t) => typeof t === 'string')).toBe(true)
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
