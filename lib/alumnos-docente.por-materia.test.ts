import { describe, expect, it } from 'vitest'
import {
  armarFilas,
  armarTemas,
  elegirSugerencia,
  flojosPorMateria,
  resumir,
  temaMasFlojoDe,
  temasDeIntentos,
  temasDeLaMateria,
  temasFlojosDe,
  temasDeMateria,
  type IntentoParaTemas,
  type MiembroCrudo,
} from './alumnos-docente'
import { renglonDelAlumno, resumenDeLaSemana } from './esta-semana'
import { ultimaTareaParaContar } from './mensajes-whatsapp'

/** EQD1.3 · El nivel de un tema es por materia: «Funciones» de Matemática y de Física son dos. */
const intento = (materiaId: number, materia: string | undefined, bien: number, de: number, tema = 'Funciones', userId = 'ana'): IntentoParaTemas => ({
  userId,
  assignmentId: null,
  materiaId,
  ...(materia === undefined ? {} : { materiaNombre: materia }),
  dia: '2026-12-20',
  temas: [tema],
  correctas: bien,
  calificadas: de,
  respuestas: [{ topicName: tema, correcta: true, veces: bien }, { topicName: tema, correcta: false, veces: de - bien }].filter((r) => r.veces > 0),
})
const temasDe = (intentos: IntentoParaTemas[], userId = 'ana') => armarTemas(temasDeIntentos(intentos).get(userId) ?? [])
const miembro = (materiaId: number, materia: string, userId = 'ana', nombre = 'Ana'): MiembroCrudo => ({ userId, nombre, grupoId: materiaId * 10, grupoNombre: `G${materiaId}`, materiaId, materia, contexto: '', esInvitadoSinCuenta: false }) as unknown as MiembroCrudo
const actividad = [{ userId: 'ana', ultimaVez: '2026-12-20T10:00:00.000Z', intentos: 2, tareasEntregadas: 0, correctas: 9, calificadas: 18, practicas: 2, notaDeTareas: null }]
const ahora = new Date('2026-12-27T12:00:00.000Z')

describe('EQD1.3 · dos materias', () => {
  const dos = [intento(1, 'Matemática', 9, 10), intento(2, 'Física', 1, 10)]

  it('cada materia tiene su nivel del mismo tema', () => {
    expect(temasDe(dos).map((t) => [t.materia, t.tema, t.estado, t.correctas, t.calificadas])).toEqual([
      ['Física', 'Funciones', 'flojo', 1, 10],
      ['Matemática', 'Funciones', 'dominado', 9, 10],
    ])
  })

  it('dos cursos con el mismo nombre de materia son la misma (quien repite no pierde lo que hizo)', () => {
    const temas = temasDe([intento(1, 'Matemática', 4, 5), intento(3, 'matematica ', 4, 5)])
    expect(temas).toHaveLength(1)
    expect(temas[0]).toMatchObject({ materia: 'Matemática', correctas: 8, calificadas: 10 })
    // La materia del curso nuevo ve también lo del anterior, y la del anterior lo del nuevo.
    for (const id of [1, 3]) expect(temasDeMateria(temas, id, 'Matemática')[0]).toMatchObject({ correctas: 8, calificadas: 10 })
    expect(temasDeMateria(temas, 4, 'Matemática')[0]).toMatchObject({ calificadas: 10 })
    expect(temasDeMateria(temas, 4, 'Física')).toEqual([])
  })

  it('una respuesta sin materia conocida no se pierde ni se le inventa una', () => {
    const temas = temasDe([intento(1, 'Matemática', 9, 10), { ...intento(2, undefined, 1, 10), materiaId: undefined }])
    expect(temas.map((t) => [t.materia, t.calificadas])).toEqual([[undefined, 10], ['Matemática', 10]])
  })

  it('la fila: el flojo dice su materia y «armarle una tarea» va a esa materia', () => {
    const temas = new Map([['ana', temasDe(dos)]])
    const [fila] = armarFilas([miembro(1, 'Matemática'), miembro(2, 'Física')], [], actividad, temas)
    expect(fila.temaMasFlojo).toBe('Funciones')
    expect(fila.temaMasFlojoMateria).toBe('Física')
    expect(fila.temaMasFlojoMateriaId).toBe(2)
    expect(fila.chips.map((c) => [c.tema, c.materia])).toEqual([['Funciones', 'Matemática'], ['Funciones', 'Física']])
    expect(fila.flojosPorMateria).toEqual({ 1: [], 2: ['Funciones'] })
    expect(elegirSugerencia([fila], ahora)).toMatchObject({ tema: 'Funciones', materia: 'Física', materiaId: 2 })
  })

  it('está en dos materias y solo tiene datos en una: igual se dice de cuál', () => {
    const [fila] = armarFilas([miembro(1, 'Matemática'), miembro(2, 'Física')], [], actividad, new Map([['ana', temasDe([intento(2, 'Física', 1, 10)])]]))
    expect(fila.temaMasFlojoMateria).toBe('Física')
  })

  it('el resumen cuenta por materia y la nombra', () => {
    const temas = new Map([
      ['ana', temasDe([intento(1, 'Matemática', 1, 10), intento(2, 'Física', 1, 10)])],
      ['beto', temasDe([intento(2, 'Física', 1, 10, 'Funciones', 'beto')], 'beto')],
    ])
    expect(resumir(temas, 0).temaMasFlojo).toEqual({ tema: 'Funciones', materia: 'Física', alumnos: 2, deCuantos: 2 })
  })

  it('flojosPorMateria con un curso repetido ve el mismo tema desde los dos', () => {
    const temas = temasDe([intento(1, 'Matemática', 1, 10)])
    expect(flojosPorMateria(temas, [1, 3], (id) => 'Matemática')).toEqual({ 1: ['Funciones'], 3: ['Funciones'] })
  })
})

describe('EQD1.3 · con una sola materia nada cambia', () => {
  const datos = (conNombre: boolean) => [
    intento(1, conNombre ? 'Matemática' : undefined, 9, 10, 'Potencias'),
    intento(1, conNombre ? 'Matemática' : undefined, 1, 10, 'Funciones'),
    intento(3, conNombre ? 'Matemática' : undefined, 2, 4, 'funciones'),
    intento(1, conNombre ? 'Matemática' : undefined, 0, 2, 'Áreas'),
  ]
  const armado = (conNombre: boolean) => {
    const temas = new Map([['ana', temasDe(datos(conNombre))]])
    const filas = armarFilas([miembro(1, 'Matemática'), miembro(3, 'Matemática')], [], actividad, temas)
    return { temas: temas.get('ana')!, fila: filas[0], sugerencia: elegirSugerencia(filas, ahora), resumen: resumir(temas, 0) }
  }
  const visible = (x: ReturnType<typeof armado>) => ({
    temas: x.temas.map((t) => [t.tema, t.estado, t.correctas, t.calificadas]),
    chips: x.fila.chips.map((c) => [c.tema, c.estado, c.materia]),
    flojo: [x.fila.temaMasFlojo, x.fila.temaMasFlojoMateria ?? null],
    masFlojo: temaMasFlojoDe(x.temas)?.tema,
    sugerencia: x.sugerencia && { ...x.sugerencia, materiaId: null },
    resumen: x.resumen,
  })

  it('mismos niveles, textos y orden que sin mirar la materia', () => {
    expect(visible(armado(true))).toEqual(visible(armado(false)))
    expect(armado(true).temas.map((t) => t.tema)).toEqual(['Áreas', 'Funciones', 'Potencias'])
  })
})

describe('EQD1.3 · donde se cuenta afuera', () => {
  const tareas = { tarea: 'Parcial', temas: ['Funciones'], correctas: 5, calificadas: 10, completadoEl: '2026-12-01', deTarea: true, diagnostico: false, asignacionId: 1, materiaDelGrupo: 'Matemática' }
  const flojoEnFisica = [{ tema: 'Funciones', materia: 'Física', estado: 'flojo' as const, correctas: 1, calificadas: 10 }]

  it('«Contarle cómo le fue» no trae lo flojo de otra materia', () => {
    const r = ultimaTareaParaContar([tareas], (materia) => temasFlojosDe(temasDeLaMateria(flojoEnFisica, materia)))
    expect(r).toMatchObject({ reforzar: [], flojos: [] })
    expect(ultimaTareaParaContar([{ ...tareas, materiaDelGrupo: 'fisica' }], (materia) => temasFlojosDe(temasDeLaMateria(flojoEnFisica, materia)))).toMatchObject({ reforzar: ['Funciones'], flojos: ['Funciones'] })
  })

  it('«Esta semana» y el resumen dicen la materia del tema flojo', () => {
    const semana = resumenDeLaSemana([{ nombre: 'Ana', intentos: 1, ejercicios: 10, correctas: 1, calificadas: 10, temaMasFlojo: 'Funciones', temaMasFlojoMateria: 'Física' }])
    expect(semana.frase).toContain('«Funciones (Física)»')
    expect(renglonDelAlumno(semana.filas[0])).toContain('funciones (Física)')
  })
})
