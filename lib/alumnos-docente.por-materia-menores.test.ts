import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQD1.3 · Los menores de la revisión: la sugerencia, la tarea armada, el curso actual, «en qué mejoró» y la evidencia. */
const { filas } = vi.hoisted(() => ({ filas: { miembros: [] as Record<string, unknown>[], practica: [] as Record<string, unknown>[], intentos: [] as Record<string, unknown>[] } }))
vi.mock('@/lib/db', () => ({
  sql: async (strings: TemplateStringsArray) => {
    const q = strings.join('?')
    if (q.includes('u.is_guest') && q.includes('JOIN teacher_programs p')) return filas.miembros
    if (q.includes('ans.topic_name, ans.is_correct, att.completed_at')) return filas.practica
    if (q.includes('AS respuestas')) return filas.intentos
    if (q.includes('COUNT(DISTINCT att.user_id)')) return [{ alumnos: 1, ejercicios: 20, desde: '2026-12-20T10:00:00Z' }]
    return []
  },
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { armarFilas, elegirSugerencia, type MiembroCrudo, type TemaDeAlumno } from './alumnos-docente'
import { leerFichaAlumno } from './alumnos-docente-server'
import { fraseDeEvidencia } from './evidencia-del-muro'
import { leerEvidencia } from './evidencia-del-muro-server'
import { materiaParaArmarle } from './tarea-para-alumno'

beforeEach(() => {
  filas.miembros = []
  filas.practica = []
  filas.intentos = []
})

const AHORA = new Date('2026-12-27T12:00:00Z')
const miembro = (materiaId: number, materia: string): MiembroCrudo => ({ userId: 'u1', nombre: 'Ana', contexto: null, grupoId: materiaId, grupoNombre: materia, materia, materiaId, esInvitadoSinCuenta: false, seSumoEl: '2026-03-01T00:00:00Z' })
const flojo = (materia: string | undefined, porMateria: number[], tema = 'Funciones'): TemaDeAlumno => ({ tema, ...(materia ? { materia } : {}), estado: 'flojo', correctas: 1, calificadas: 10, porMateria: porMateria.map((materiaId) => ({ materiaId, correctas: 1, calificadas: 10 })) })

describe('la sugerencia no arma en otra materia', () => {
  const sugerir = (miembros: MiembroCrudo[], temas: TemaDeAlumno[]) => {
    const [fila] = armarFilas(miembros, [], [], new Map([['u1', temas]]))
    return elegirSugerencia([{ ...fila, ultimaVez: '2026-11-01T00:00:00Z' }], AHORA)
  }
  it('flojo en Física y hoy solo en Matemática: sin materia', () => {
    expect(sugerir([miembro(1, 'Matemática')], [flojo('Física', [2])])).toMatchObject({ materia: 'Física', materiaId: null })
  })
  it('si coincide, o no hay materia puesta, la única', () => {
    expect(sugerir([miembro(1, 'Matemática')], [flojo('Matemática', [1])])?.materiaId).toBe(1)
    expect(sugerir([miembro(1, 'Matemática')], [flojo(undefined, [1])])?.materiaId).toBe(1)
  })
  it('entre dos cursos de la materia del tema, el último al que se sumó', () => {
    const miembros = [miembro(1, 'Matemática'), miembro(2, 'Física'), miembro(3, 'matematica')]
    expect(sugerir(miembros, [flojo('Matemática', [1])])?.materiaId).toBe(3)
  })
})

describe('la tarea que se le arma', () => {
  const nombres: Record<number, string> = { 1: 'Matemática', 2: 'Física', 3: 'Matemática' }
  const nombreDe = (id: number) => nombres[id]
  it('con una sola materia no viajan temas de otra', () => {
    expect(materiaParaArmarle([1], [flojo('Física', [2], 'Vectores'), flojo('Matemática', [1])], nombreDe)).toEqual({ materiaId: 1, temas: ['Funciones'] })
  })
  it('quien repite: lo flojo del curso anterior va al curso actual', () => {
    expect(materiaParaArmarle([1, 3], [flojo(undefined, [1])], nombreDe)).toEqual({ materiaId: 3, temas: ['Funciones'] })
    expect(materiaParaArmarle([1, 2, 3], [flojo('Matemática', [1])], nombreDe)).toEqual({ materiaId: 3, temas: ['Funciones'] })
  })
})

describe('«en qué mejoró» y la evidencia', () => {
  const respuesta = (materia: string, correcta: boolean, dia: number) => ({ topic_name: 'Funciones', is_correct: correcta, completed_at: `2026-12-0${dia}T10:00:00Z`, materia_del_grupo: materia })
  const fila = (materiaId: number, materia: string) => ({ teacher_id: 'd', user_id: 'u1', display_name: 'Ana', contexto: null, joined_at: '2026-03-01T00:00:00Z', grupo_id: materiaId, grupo_nombre: materia, materia_id: materiaId, subject_name: materia, is_guest: false, ejemplo: false })
  const intento = (materiaId: number, materia: string, bien: number) => ({ id: materiaId, user_id: 'u1', topics: ['Funciones'], materia_id: materiaId, materia_nombre: materia, dia: '2026-12-20', correct_answers: bien, total_questions: 10, ungraded_answers: 0, respuestas: [{ t: 'Funciones', c: true, n: bien }, { t: 'Funciones', c: false, n: 10 - bien }] })

  it('la misma materia escrita distinto junta sus respuestas', async () => {
    filas.miembros = [fila(1, 'Matemática'), fila(2, 'Física')]
    filas.intentos = [intento(1, 'Matemática', 5), intento(2, 'Física', 5)]
    filas.practica = [respuesta('Matemática', false, 1), respuesta('Matemática', false, 2), respuesta('matematica', true, 3), respuesta('matematica', true, 4)]
    expect((await leerFichaAlumno('d', 'u1'))?.temaQueMejoro).toBe('Funciones (Matemática)')
  })

  it('el tema más flojo de la evidencia no junta materias, y dice la suya', async () => {
    filas.intentos = [intento(1, 'Matemática', 10), intento(2, 'Física', 1)]
    expect(fraseDeEvidencia(await leerEvidencia('d'), AHORA, 2)).toContain('El tema más flojo: funciones (Física).')
    filas.intentos = [intento(1, 'Matemática', 1)]
    expect(fraseDeEvidencia(await leerEvidencia('d'), AHORA, 2)).toContain('El tema más flojo: funciones.')
  })
})
