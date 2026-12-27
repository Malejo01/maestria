import { ESTA_SEMANA, REPORTE_DOS } from '@/lib/textos'
import { describe, expect, it } from 'vitest'
import {
  armarCursoDeLaSemana,
  claseInicial,
  cuantosPracticaron,
  entregoSinPracticar,
  esDeCurso,
  esPertenenciaParticular,
  esSoloParticular,
  partesDelAlumno,
  renglonDelAlumno,
  repartirPorClase,
  resumenDeLaSemana,
  temaParaFrase,
  textoParaCopiar,
  type AlumnoDeLaSemana,
  type TareaDelCurso,
} from './esta-semana'

const alumno = (nombre: string, parcial: Partial<AlumnoDeLaSemana> = {}): AlumnoDeLaSemana => ({
  nombre,
  intentos: 0,
  ejercicios: 0,
  correctas: 0,
  calificadas: 0,
  temaMasFlojo: null,
  ...parcial,
})
const AHORA = new Date('2026-11-27T15:00:00-03:00')

describe('resumenDeLaSemana (AB5)', () => {
  it('sin alumnos: lo dice y no inventa nada', () => {
    const r = resumenDeLaSemana([])
    expect(r).toMatchObject({ total: 0, practicaron: 0, nadie: false })
    expect(r.frase).toBe('Todavía no tenés alumnos.')
    expect(textoParaCopiar(r, AHORA)).toBe('Esta semana en MaestrIA (del 20/11 al 27/11)\nTodavía no tenés alumnos.')
  })

  it('un alumno que practicó', () => {
    const r = resumenDeLaSemana([alumno('Juan Pérez', { intentos: 2, ejercicios: 12, correctas: 7, calificadas: 12, temaMasFlojo: 'Logaritmos: propiedades' })])
    expect(r.frase).toBe('Tu alumno practicó esta semana. A Juan le cuesta «Logaritmos».')
    expect(renglonDelAlumno(r.filas[0])).toBe('Juan practicó 12 ejercicios, 58 % de aciertos. Le falta: logaritmos.')
  })

  it('un alumno que entró y no practicó: nadie, y se ofrece recordárselo (no reenviar un link que ya usó)', () => {
    const r = resumenDeLaSemana([alumno('Ana', { temaMasFlojo: 'Funciones' })])
    expect(r.nadie).toBe(true)
    expect(r.frase).toBe(ESTA_SEMANA.nadiePractico.entraron.uno)
    expect(r.frase).not.toMatch(/link/)
    expect(renglonDelAlumno(r.filas[0])).toBe('Ana: no practicó.')
  })

  it('AQ2 · quien todavía no entró no «dejó de practicar»: el titular y el renglón lo dicen', () => {
    const uno = resumenDeLaSemana([alumno('Ana', { todaviaNoEntro: true })])
    expect(uno.frase).toBe(REPORTE_DOS.todaviaNoEntro.uno)
    expect(renglonDelAlumno(uno.filas[0])).toBe(REPORTE_DOS.todaviaNoEntro.renglon('Ana'))
    const varios = resumenDeLaSemana([alumno('Ana', { todaviaNoEntro: true }), alumno('Beto', { todaviaNoEntro: true })])
    expect(varios.frase).toBe(REPORTE_DOS.todaviaNoEntro.varios(2))
    // Uno no entró y el otro entró y no practicó: se dice cuántos no entraron.
    const mezcla = resumenDeLaSemana([alumno('Ana', { todaviaNoEntro: true }), alumno('Beto')])
    expect(mezcla.frase).toBe('Nadie practicó todavía: 1 de tus 2 alumnos todavía no entró.')
  })

  it('AQ2 · «Tareas: 1 de 2 entregadas», con o sin nota; sin entregas no hay línea', () => {
    const conNota = resumenDeLaSemana([alumno('Ana', { intentos: 1, notaDeTareas: 8, tareasAsignadas: 2, tareasEntregadas: 1 })]).filas[0]
    expect(partesDelAlumno(conNota)).toEqual(['Tareas de esta semana: 1 de 2 entregadas, nota 8,0 de 10'])
    expect(renglonDelAlumno(conNota)).toBe('Ana: Tareas de esta semana: 1 de 2 entregadas, nota 8,0 de 10.')
    const sinNota = resumenDeLaSemana([alumno('Beto', { intentos: 1, tareasAsignadas: 1, tareasEntregadas: 1 })]).filas[0]
    expect(partesDelAlumno(sinNota)).toEqual(['Tareas de esta semana: 1 de 1 entregada'])
    const ninguna = resumenDeLaSemana([alumno('Caro', { tareasAsignadas: 2, tareasEntregadas: 0 })]).filas[0]
    expect(partesDelAlumno(ninguna)).toEqual([])
  })

  it('un tema largo se corta sin dejar «….»', () => {
    const largo = 'Media aritmética, mediana y moda en datos agrupados y no agrupados con tablas de frecuencia'
    expect(temaParaFrase(largo).endsWith('…')).toBe(true)
    const r = resumenDeLaSemana([alumno('Ana', { intentos: 1, ejercicios: 3, temaMasFlojo: largo })])
    expect(r.frase).not.toMatch(/…\./)
    expect(renglonDelAlumno(r.filas[0])).not.toMatch(/…\./)
  })

  it('nombra a quien practicó y tiene un tema flojo antes que a quien no practicó', () => {
    const r = resumenDeLaSemana([
      alumno('Bruno', { temaMasFlojo: 'Fracciones' }),
      alumno('Sofía', { intentos: 2, ejercicios: 10, correctas: 2, calificadas: 10, temaMasFlojo: 'Ecuaciones' }),
    ])
    expect(r.frase).toBe('1 de tus 2 alumnos practicó esta semana. A Sofía le cuesta «Ecuaciones».')
  })

  it('varios, con alumnos sin intentos: «3 de tus 4» y nombra al de menor porcentaje con un tema flojo', () => {
    const r = resumenDeLaSemana([
      alumno('Juan', { intentos: 1, ejercicios: 5, correctas: 2, calificadas: 5, temaMasFlojo: 'Logaritmos' }),
      alumno('Ana', { intentos: 3, ejercicios: 20, correctas: 18, calificadas: 20, temaMasFlojo: 'Funciones' }),
      alumno('Pedro', { intentos: 1, ejercicios: 10, correctas: 10, calificadas: 10 }),
      alumno('Lucía'),
    ])
    expect(r.practicaron).toBe(3)
    expect(r.frase).toBe('3 de tus 4 alumnos practicaron esta semana. A Juan le cuesta «Logaritmos».')
    expect(textoParaCopiar(r, AHORA).split('\n')).toEqual([
      'Esta semana en MaestrIA (del 20/11 al 27/11)',
      '3 de tus 4 alumnos practicaron esta semana. A Juan le cuesta «Logaritmos».',
      '',
      'Juan practicó 5 ejercicios, 40 % de aciertos. Le falta: logaritmos.',
      'Ana practicó 20 ejercicios, 90 % de aciertos. Le falta: funciones.',
      'Pedro practicó 10 ejercicios, 100 % de aciertos.',
      'Lucía: no practicó.',
    ])
  })

  it('el singular y el «todos» bien dichos', () => {
    expect(resumenDeLaSemana([alumno('A', { intentos: 1, ejercicios: 1 }), alumno('B')]).frase).toBe('1 de tus 2 alumnos practicó esta semana.')
    expect(resumenDeLaSemana([alumno('A', { intentos: 1, ejercicios: 3 }), alumno('B', { intentos: 2, ejercicios: 5 })]).frase).toBe('Tus 2 alumnos practicaron esta semana.')
  })

  it('no inventa: sin respuestas corregidas no hay porcentaje; sin tema flojo no se nombra a nadie', () => {
    const r = resumenDeLaSemana([alumno('Sofía', { intentos: 1, ejercicios: 1, correctas: 0, calificadas: 0 })])
    expect(r.frase).toBe('Tu alumno practicó esta semana.')
    expect(renglonDelAlumno(r.filas[0])).toBe('Sofía practicó 1 ejercicio.')
    expect(textoParaCopiar(r, AHORA)).not.toMatch(/%|undefined|null|NaN/)
  })
})

describe('AK3 · tareas y práctica nunca se mezclan', () => {
  it('dice la nota de tareas y la práctica por separado, sin un porcentaje juntando las dos', () => {
    const r = resumenDeLaSemana([alumno('Juan', { intentos: 3, ejercicios: 12, correctas: 6, calificadas: 12, notaDeTareas: 8 })])
    expect(renglonDelAlumno(r.filas[0])).toBe('Juan: Tareas de esta semana: nota 8,0 de 10. Practicó 12 ejercicios, 50 % de aciertos.')
    expect(r.filas[0]).toMatchObject({ notaDeTareas: 8, porcentajePractica: 50 })
  })

  it('con sólo tareas no inventa una práctica', () => {
    const r = resumenDeLaSemana([alumno('Ana', { intentos: 1, notaDeTareas: 9 })])
    expect(renglonDelAlumno(r.filas[0])).toBe('Ana: Tareas de esta semana: nota 9,0 de 10.')
    expect(r.filas[0].porcentajePractica).toBeNull()
  })
})

describe('AK3 · las dos líneas de «Esta semana»', () => {
  it('una línea por población, con la nota igual que en el resto de las pantallas', () => {
    const r = resumenDeLaSemana([alumno('Sofía', { intentos: 3, ejercicios: 20, correctas: 10, calificadas: 20, notaDeTareas: 1.7 })])
    expect(partesDelAlumno(r.filas[0])).toEqual(['Tareas de esta semana: nota 1,7 de 10', 'Práctica: 20 ejercicios esta semana'])
  })

  it('sólo práctica o sólo tareas: una sola línea', () => {
    expect(partesDelAlumno(resumenDeLaSemana([alumno('A', { intentos: 1, ejercicios: 1 })]).filas[0])).toEqual(['Práctica: 1 ejercicio esta semana'])
    expect(partesDelAlumno(resumenDeLaSemana([alumno('B', { intentos: 1, notaDeTareas: 8 })]).filas[0])).toEqual(['Tareas de esta semana: nota 8,0 de 10'])
  })
})

describe('AK3 · el titular cuenta sólo la práctica propia', () => {
  it('quien sólo hizo una tarea no cuenta como «practicó», pero tampoco como «no hizo nada»', () => {
    const r = resumenDeLaSemana([alumno('Ana', { intentos: 1, notaDeTareas: 9 }), alumno('Bruno')])
    expect(r.practicaron).toBe(0)
    expect(r.conActividad).toBe(1)
    expect(r.nadie).toBe(false)
    // AT2: con una entrega, el titular la dice.
    expect(r.frase).toBe('1 entregó la tarea; nadie practicó por su cuenta.')
  })

  it('con práctica de por medio, «1 de tus 2 alumnos practicó» y lo entregado no suma otra cifra (EQB4.1)', () => {
    const r = resumenDeLaSemana([alumno('Ana', { intentos: 2, ejercicios: 5 }), alumno('Bruno', { intentos: 1, notaDeTareas: 7 })])
    expect(r.frase).toBe('1 de tus 2 alumnos practicó esta semana.')
  })
})

describe('AT2 · «Nadie practicó todavía» no se dice cuando hay entregas', () => {
  it('12 entregaron la tarea y nadie practicó: lo dice así', () => {
    const entregaron = Array.from({ length: 12 }, (_, i) => alumno(`Alumno ${i}`, { intentos: 1, tareasAsignadas: 1, tareasEntregadas: 1, notaDeTareas: 7 }))
    const r = resumenDeLaSemana([...entregaron, alumno('Falta Uno')])
    expect(r.nadie).toBe(false)
    expect(r.frase).toBe('12 entregaron la tarea; nadie practicó por su cuenta.')
    expect(r.frase).not.toMatch(/Nadie practicó todavía/)
  })

  it('una entrega de una tarea anterior a la semana (sin intentos en los 7 días) también cuenta', () => {
    const r = resumenDeLaSemana([alumno('Ana', { intentos: 0, tareasAsignadas: 2, tareasEntregadas: 1 }), alumno('Beto')])
    expect(r.nadie).toBe(false)
    expect(r.filas[0].activo).toBe(true)
    expect(r.frase).toBe('1 entregó la tarea; nadie practicó por su cuenta.')
  })

  it('sin entregas ni práctica (y ya entraron) dice que nadie practicó y propone recordárselo', () => {
    const r = resumenDeLaSemana([alumno('Ana'), alumno('Beto')])
    expect(r.nadie).toBe(true)
    expect(r.frase).toBe(ESTA_SEMANA.nadiePractico.entraron.varios(2))
  })

  it('con práctica, el titular cuenta a los que practicaron como siempre', () => {
    const r = resumenDeLaSemana([alumno('Ana', { intentos: 1, ejercicios: 5, correctas: 4, calificadas: 5 }), alumno('Beto', { intentos: 1, tareasEntregadas: 1 })])
    expect(r.frase).toBe('1 de tus 2 alumnos practicó esta semana.')
  })
})

describe('AT2 · particulares y cursos', () => {
  const fila = (nombre: string, soloParticular?: boolean) => resumenDeLaSemana([alumno(nombre, { soloParticular })]).filas[0]

  it('esDeCurso: sólo quien entró con el código; sin el dato es particular', () => {
    expect(esDeCurso({ soloParticular: false })).toBe(true)
    expect(esDeCurso({ soloParticular: true })).toBe(false)
    expect(esDeCurso({})).toBe(false)
  })

  it('con las dos clases hay pestañas; con una sola, no', () => {
    expect(repartirPorClase([fila('Ana', true), fila('Beto', false)])).toMatchObject({ dosClases: true })
    expect(repartirPorClase([fila('Ana', true), fila('Cami')]).dosClases).toBe(false)
    expect(repartirPorClase([fila('Beto', false)]).dosClases).toBe(false)
    expect(repartirPorClase([])).toEqual({ particulares: [], cursos: [], dosClases: false })
  })

  const tarea: TareaDelCurso = { id: 7, titulo: 'Fracciones', materia: 'Matemática', temas: ['Fracciones'], codigo: 'ABC234', hasta: null }
  const datos = { grupoId: 4, nombre: '3.º B', materia: 'Matemática', tarea }

  it('un curso: cuántos entregaron y cuántos no, con los invitados que no entraron entre los «no»', () => {
    const curso = armarCursoDeLaSemana({
      ...datos,
      miembros: [
        { userId: 'a', nombre: 'Ana' },
        { userId: 'b', nombre: 'Beto' },
        { userId: 'c', nombre: 'Cami' },
      ],
      entregaron: new Set(['a', 'b']),
      invitados: [{ nombre: 'Dani' }],
    })
    expect(curso).toMatchObject({ entregaron: 2, noEntregaron: 2, faltan: ['Cami', 'Dani'] })
  })

  it('un intento de alguien que ya no está en el grupo no suma', () => {
    const curso = armarCursoDeLaSemana({ ...datos, miembros: [{ userId: 'a', nombre: 'Ana' }], entregaron: new Set(['a', 'fantasma']), invitados: [] })
    expect(curso).toMatchObject({ entregaron: 1, noEntregaron: 0 })
  })

  it('sin tarea a la vista: no inventa números', () => {
    const curso = armarCursoDeLaSemana({ ...datos, tarea: null, miembros: [{ userId: 'a', nombre: 'Ana' }], entregaron: new Set(), invitados: [] })
    expect(curso).toMatchObject({ tarea: null, entregaron: 0, noEntregaron: 0, faltan: [] })
  })

  it('«Copiar resumen» suma una línea por curso y no repite a sus alumnos', () => {
    const r = resumenDeLaSemana([alumno('Ana', { soloParticular: true, intentos: 1, ejercicios: 3, correctas: 2, calificadas: 3 }), alumno('Beto', { soloParticular: false })])
    const curso = armarCursoDeLaSemana({ ...datos, miembros: [{ userId: 'b', nombre: 'Beto' }], entregaron: new Set(), invitados: [] })
    const texto = textoParaCopiar(r, AHORA, [curso])
    expect(texto).toContain('3.º B: 0 de 1 entregaron Fracciones.')
    expect(texto).toContain('Ana practicó 3 ejercicios')
    expect(texto).not.toContain('Beto:')
  })
})

describe('AT6b · la pestaña con la que abre «Esta semana»', () => {
  const clases = (particulares: number, cursos: number) => ({ particulares: Array(particulares).fill(null), cursos: Array(cursos).fill(null) })
  it('abre en la que tiene más alumnos', () => {
    expect(claseInicial(clases(2, 28), 'particular')).toBe('cursos')
    expect(claseInicial(clases(5, 1), 'curso')).toBe('particulares')
  })
  it('con la misma cantidad manda la modalidad', () => {
    expect(claseInicial(clases(3, 3), 'curso')).toBe('cursos')
    expect(claseInicial(clases(3, 3), 'particular')).toBe('particulares')
    expect(claseInicial(clases(3, 3), null)).toBe('particulares')
  })
})

describe('AT6b · un alumno particular que entró por su link sigue siendo particular', () => {
  // `usarInvitacion` borra la invitación al entrar: el alumno ya no tiene `particular: true` en su pertenencia.
  const entroPorSuLink = { pertenencias: [{ particular: false }] }
  const sumadoConInvitacion = { pertenencias: [{ particular: true }] }

  it('con modalidad «particular», todos lo son (igual que en el cupo)', () => {
    expect(esSoloParticular(entroPorSuLink, 'particular')).toBe(true)
    expect(esPertenenciaParticular({ particular: false }, 'particular')).toBe(true)
  })
  it('con «curso» o sin dato, la regla de siempre: el que sumó el docente es particular, el del código es de curso', () => {
    for (const modalidad of ['curso', null] as const) {
      expect(esSoloParticular(entroPorSuLink, modalidad)).toBe(false)
      expect(esSoloParticular(sumadoConInvitacion, modalidad, 'ambos')).toBe(true)
    }
  })
  it('quien todavía no entró es particular; sin pertenencias, no', () => {
    expect(esSoloParticular({ pendiente: { invitacionId: 1 } }, 'curso', 'ambos')).toBe(true)
    // EQD5.1: quien trabaja sólo con cursos lo tiene en su curso.
    expect(esSoloParticular({ pendiente: { invitacionId: 1 } }, 'curso')).toBe(false)
    expect(esSoloParticular({ pertenencias: [] }, 'particular')).toBe(false)
    expect(esSoloParticular({ pertenencias: [{ particular: true }, { particular: false }] }, 'curso')).toBe(false)
  })
})

describe('sinFrasesRepetidas (AY5)', () => {
  it('el mismo alumno con el mismo examen dos veces sale una; dos materias distintas, dos frases', async () => {
    const { sinFrasesRepetidas } = await import('./esta-semana')
    const f = (alumnoClave: string, frase: string) => ({ alumnoClave, frase })
    const lengua = 'A Ernesto le quedan 2 días para el examen de Lengua.'
    expect(sinFrasesRepetidas([f('e1', lengua), f('e1', lengua), f('e1', 'A Ernesto le quedan 2 días para el examen de Historia.')]).map((e) => e.frase)).toEqual([lengua, 'A Ernesto le quedan 2 días para el examen de Historia.'])
  })
  it('dos Ana distintas con el mismo examen se quedan las dos (no se oculta a una persona)', async () => {
    const { sinFrasesRepetidas } = await import('./esta-semana')
    const frase = 'A Ana le quedan 2 días para el examen de Lengua.'
    expect(sinFrasesRepetidas([{ alumnoClave: 'a1', frase }, { alumnoClave: 'a2', frase }])).toHaveLength(2)
  })
})

describe('LS153 · «nadie practicó»: no es lo mismo que no hayan entrado a que no practiquen', () => {
  it('cuantosPracticaron con 0: ninguno entró, entraron todos o hay de los dos', () => {
    expect(cuantosPracticaron(0, 1, 1)).toBe(REPORTE_DOS.todaviaNoEntro.uno)
    expect(cuantosPracticaron(0, 3, 3)).toBe(REPORTE_DOS.todaviaNoEntro.varios(3))
    expect(cuantosPracticaron(0, 1, 0)).toBe('Tu alumno ya entró, pero todavía no practicó. ¿Se lo recordás?')
    expect(cuantosPracticaron(0, 4, 0)).toBe('Tus 4 alumnos ya entraron, pero nadie practicó todavía. ¿Se lo recordás?')
    expect(cuantosPracticaron(0, 4, 1)).toBe('Nadie practicó todavía: 1 de tus 4 alumnos todavía no entró.')
    expect(cuantosPracticaron(0, 4, 3)).toBe('Nadie practicó todavía: 3 de tus 4 alumnos todavía no entraron.')
  })
  it('sin el tercer dato se comporta como «entraron todos» (los llamadores que no lo saben)', () => {
    expect(cuantosPracticaron(0, 2)).toBe('Tus 2 alumnos ya entraron, pero nadie practicó todavía. ¿Se lo recordás?')
  })
  it('con alguien que practicó, el dato de los que no entraron no cambia la frase', () => {
    expect(cuantosPracticaron(1, 3, 2)).toBe('1 de tus 3 alumnos practicó esta semana.')
    expect(cuantosPracticaron(3, 3, 0)).toBe('Tus 3 alumnos practicaron esta semana.')
  })
  it('el resumen cuenta bien a los que no entraron, aunque las filas vengan mezcladas', () => {
    const r = resumenDeLaSemana([alumno('Ana', { todaviaNoEntro: true }), alumno('Beto', { todaviaNoEntro: true }), alumno('Cami')])
    expect(r.frase).toBe('Nadie practicó todavía: 2 de tus 3 alumnos todavía no entraron.')
    expect(r.nadie).toBe(true)
  })
})

describe('LS350 · el texto para copiar usa los días de Argentina', () => {
  it('a las 22:30 de Argentina (01:30 UTC del día siguiente) el rango termina ese mismo día', () => {
    const ahora = new Date('2026-11-28T01:30:00.000Z')
    const r = { frase: 'x', total: 0, conActividad: 0, filas: [] } as unknown as Parameters<typeof textoParaCopiar>[0]
    expect(textoParaCopiar(r, ahora).split('\n')[0]).toBe('Esta semana en MaestrIA (del 20/11 al 27/11)')
  })
})

describe('CE1 · practicar y entregar no se mezclan', () => {
  it('«1 de tus 3 practicó» no deja a los que entregaron como si no hubieran hecho nada', () => {
    const r = resumenDeLaSemana([
      alumno('A', { intentos: 2, ejercicios: 5 }),
      alumno('B', { intentos: 1, tareasAsignadas: 1, tareasEntregadas: 1 }),
      alumno('C', { intentos: 1, tareasAsignadas: 1, tareasEntregadas: 1 }),
    ])
    expect(r.frase).toBe('1 de tus 3 alumnos practicó esta semana.')
  })

  it('con uno solo que entregó, va en singular', () => {
    const r = resumenDeLaSemana([alumno('A', { intentos: 2, ejercicios: 5 }), alumno('B', { intentos: 1, tareasAsignadas: 1, tareasEntregadas: 1 })])
    expect(r.frase).toBe('1 de tus 2 alumnos practicó esta semana.')
  })

  it('la línea del alumno que no recibió la tarea no cuenta una de más', () => {
    const f = resumenDeLaSemana([alumno('Carla', { intentos: 0, tareasAsignadas: 0, tareasEntregadas: 0 })]).filas[0]
    expect(partesDelAlumno(f)).toEqual([])
  })
})

describe('CE1 · entregoSinPracticar (criterio único)', () => {
  const fila = (p: Partial<AlumnoDeLaSemana>) => resumenDeLaSemana([alumno('A', p)]).filas[0]
  it('entregó y no practicó: sí; entregó y practicó: no; ni una cosa ni otra: no', () => {
    expect(entregoSinPracticar(fila({ intentos: 1, tareasEntregadas: 1 }))).toBe(true)
    expect(entregoSinPracticar(fila({ intentos: 1, notaDeTareas: 7 }))).toBe(true)
    expect(entregoSinPracticar(fila({ intentos: 2, ejercicios: 3, tareasEntregadas: 1 }))).toBe(false)
    expect(entregoSinPracticar(fila({}))).toBe(false)
  })
})
