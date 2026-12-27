import { materiaParaArmarle } from '@/lib/tarea-para-alumno'
import { describe, expect, it } from 'vitest'
import { andaFlojoEn, hrefDeArmarParaAlumno, pedidoDeArmado, TEMAS_EN_LA_URL, validarAlumnoParaArmar } from '@/lib/tarea-para-alumno'
import { esEmpiezaFlojo, temasParaArmarle, estadoDeTema, RESPUESTAS_PARA_FLOJO } from '@/lib/alumnos-docente'

describe('CE2 · «Empieza flojo»', () => {
  it('menos de 5 respuestas y menos de la mitad bien', () => {
    expect(esEmpiezaFlojo(0, 2)).toBe(true)
    expect(esEmpiezaFlojo(1, 3)).toBe(true)
    expect(esEmpiezaFlojo(1, 4)).toBe(true)
    expect(esEmpiezaFlojo(0, 1)).toBe(true)
  })
  it('la mitad o más bien, o sin respuestas, no', () => {
    expect(esEmpiezaFlojo(1, 2)).toBe(false)
    expect(esEmpiezaFlojo(2, 4)).toBe(false)
    expect(esEmpiezaFlojo(0, 0)).toBe(false)
  })
  it('con 5 respuestas o más manda «Flojo»: el umbral no se mueve', () => {
    expect(RESPUESTAS_PARA_FLOJO).toBe(5)
    expect(esEmpiezaFlojo(0, 5)).toBe(false)
    expect(estadoDeTema(1, 5)).toBe('flojo')
    expect(estadoDeTema(0, 2)).toBe('sin_datos')
  })
  it('temasParaArmarle: primero los flojos, después los que empiezan flojo; ni dominados ni sin datos a secas', () => {
    const temas = [
      { tema: 'Dominado', correctas: 8, calificadas: 8, estado: 'dominado' as const },
      { tema: 'Empieza', correctas: 0, calificadas: 2, estado: 'sin_datos' as const },
      { tema: 'Sin datos', correctas: 2, calificadas: 2, estado: 'sin_datos' as const },
      { tema: 'Flojo', correctas: 1, calificadas: 7, estado: 'flojo' as const },
    ]
    expect(temasParaArmarle(temas)).toEqual(['Flojo', 'Empieza'])
  })
})

describe('CE2 · el enlace y su lectura', () => {
  it('lleva alumno y un tema por parámetro', () => {
    expect(hrefDeArmarParaAlumno({ materiaId: 7, alumnoId: 'u1', temas: ['Ecuaciones', 'Álgebra y más'] })).toBe(
      '/teacher?seccion=tareas&armar=1&materia=7&alumno=u1&temas=Ecuaciones&temas=%C3%81lgebra%20y%20m%C3%A1s',
    )
  })
  it('sin alumno es el de siempre', () => {
    expect(hrefDeArmarParaAlumno({ materiaId: 7 })).toBe('/teacher?seccion=tareas&armar=1&materia=7')
    expect(hrefDeArmarParaAlumno({ materiaId: null })).toBe('/teacher?seccion=tareas&armar=1')
  })
  it('tope de temas', () => {
    const href = hrefDeArmarParaAlumno({ materiaId: 1, alumnoId: 'u', temas: Array.from({ length: 20 }, (_, i) => `t${i}`) })
    expect(href.match(/temas=/g)).toHaveLength(TEMAS_EN_LA_URL)
  })
  it('pedidoDeArmado lee y limpia', () => {
    const p = new URLSearchParams('materia=7&alumno=%20u1%20&temas=a&temas=&temas=b')
    expect(pedidoDeArmado(p)).toEqual({ materiaId: 7, alumnoId: 'u1', temas: ['a', 'b'] })
    expect(pedidoDeArmado(new URLSearchParams('materia=abc&alumno='))).toEqual({ materiaId: null, alumnoId: null, temas: [] })
  })
})

describe('CE2 · validar el alumno en el destino', () => {
  const alumnos = [
    { userId: 'u1', nombre: 'Bruno', materias: [{ id: 7 }] },
    { userId: 'u2', nombre: 'Carla', materias: [{ id: 8 }] },
    { userId: null, nombre: 'Pendiente', materias: [{ id: 7 }] },
  ]
  it('de la docente y de esa materia: pasa', () => {
    expect(validarAlumnoParaArmar('u1', 7, alumnos)).toEqual({ userId: 'u1', nombre: 'Bruno' })
  })
  it('de otra materia, ajeno, sin materia o sin alumno: null', () => {
    expect(validarAlumnoParaArmar('u2', 7, alumnos)).toBeNull()
    expect(validarAlumnoParaArmar('ajeno', 7, alumnos)).toBeNull()
    expect(validarAlumnoParaArmar('u1', null, alumnos)).toBeNull()
    expect(validarAlumnoParaArmar(null, 7, alumnos)).toBeNull()
  })
})

describe('CE4 · quién anda flojo en los temas de la tarea', () => {
  it('compara sin mayúsculas ni tildes', () => {
    expect(andaFlojoEn(['Ecuaciones de primer grado'], ['ecuaciones de primer grado', 'Otra'])).toBe(true)
    expect(andaFlojoEn(['Fracciones'], ['Ecuaciones'])).toBe(false)
    expect(andaFlojoEn([], ['Ecuaciones'])).toBe(false)
    expect(andaFlojoEn(undefined, ['Ecuaciones'])).toBe(false)
    expect(andaFlojoEn(['Ecuaciones'], [])).toBe(false)
  })
})

import { armarTemas, resumir, temaMasFlojoDe } from '@/lib/alumnos-docente'

describe('CE2 · «Empieza flojo» no cambia lo que no le toca', () => {
  it('bordes: 1 de 2 y 2 de 4 no son flojos; 1 de 3 sí', () => {
    expect(esEmpiezaFlojo(1, 2)).toBe(false)
    expect(esEmpiezaFlojo(2, 4)).toBe(false)
    expect(esEmpiezaFlojo(1, 3)).toBe(true)
  })
  it('temaMasFlojoDe y resumir ignoran un tema de 0 de 2 (siguen mirando solo «Flojo»)', () => {
    const temas = armarTemas([{ tema: 'Ecuaciones', correctas: 0, calificadas: 2 }])
    expect(temas[0].estado).toBe('sin_datos')
    expect(temaMasFlojoDe(temas)).toBeNull()
    const resumen = resumir(new Map([['a', temas]]), 0)
    expect(resumen.temaMasFlojo).toBeNull()
    const conFlojo = armarTemas([
      { tema: 'Ecuaciones', correctas: 0, calificadas: 2 },
      { tema: 'Fracciones', correctas: 1, calificadas: 6 },
    ])
    expect(temaMasFlojoDe(conFlojo)?.tema).toBe('Fracciones')
    expect(resumir(new Map([['a', conFlojo]]), 0).temaMasFlojo).toMatchObject({ tema: 'Fracciones', alumnos: 1 })
  })
})

describe('L14-a · lo importado de Moodle', () => {
  it('la categoría por defecto no viaja en temas=', () => {
    const href = hrefDeArmarParaAlumno({ materiaId: 7, alumnoId: 'u1', temas: ['Importadas', 'Ecuaciones'] })
    expect(href).toBe('/teacher?seccion=tareas&armar=1&materia=7&alumno=u1&temas=Ecuaciones')
  })
})

describe('EQC9.1 · con qué materia se arma la tarea de un alumno en dos', () => {
  /** `porMateria`: [materiaId, correctas, calificadas]. El estado de arriba es el de todo junto: no decide. */
  const tema = (nombre: string, ...porMateria: [number, number, number][]) => ({
    tema: nombre,
    correctas: porMateria.reduce((n, m) => n + m[1], 0),
    calificadas: porMateria.reduce((n, m) => n + m[2], 0),
    estado: 'flojo' as const,
    porMateria: porMateria.map(([materiaId, correctas, calificadas]) => ({ materiaId, correctas, calificadas })),
  })

  it('el caso de QA y su espejo: la materia donde le fue mal, no la que tiene un tema con ese nombre', () => {
    expect(materiaParaArmarle([1, 2], [tema('Funciones', [1, 6, 6], [2, 1, 6])])).toEqual({ materiaId: 2, temas: ['Funciones'] })
    expect(materiaParaArmarle([1, 2], [tema('Funciones', [1, 1, 6], [2, 6, 6])])).toEqual({ materiaId: 1, temas: ['Funciones'] })
  })

  it('con flojos en las dos, la que más tiene, y solo los suyos', () => {
    const temas = [tema('Vectores', [1, 0, 6]), tema('Fuerza', [2, 1, 6]), tema('Calor', [2, 0, 6])]
    expect(materiaParaArmarle([1, 2], temas)).toEqual({ materiaId: 2, temas: ['Calor', 'Fuerza'] })
  })

  it('flojo solo sumando las dos: viajan esos temas, en la materia que más tiene respondidos', () => {
    // 2 de 4 en cada una: «Flojo» por el total (4 de 8), pero ninguna llega sola.
    const justo = (nombre: string, ...ids: number[]) => ({
      ...tema(nombre, ...ids.map((id) => [id, 2, 4] as [number, number, number])),
    })
    expect(materiaParaArmarle([1, 2], [justo('Funciones', 1, 2)])).toEqual({ materiaId: 1, temas: ['Funciones'] })
    const temas = [justo('Funciones', 1, 2), { ...justo('Vectores', 2), correctas: 1, calificadas: 6, porMateria: [{ materiaId: 2, correctas: 1, calificadas: 2 }, { materiaId: 9, correctas: 0, calificadas: 4 }] }]
    expect(materiaParaArmarle([1, 2], temas)).toEqual({ materiaId: 2, temas: ['Vectores', 'Funciones'] })
  })

  it('sin datos, la primera y sin temas; con una sola materia, los de siempre; sin materias, ninguna', () => {
    expect(materiaParaArmarle([1, 2], [])).toEqual({ materiaId: 1, temas: [] })
    expect(materiaParaArmarle([1, 2], [{ ...tema('Fuerza', [2, 6, 6]), estado: 'dominado' as const }])).toEqual({ materiaId: 1, temas: [] })
    expect(materiaParaArmarle([7], [{ tema: 'Fuerza', correctas: 1, calificadas: 6, estado: 'flojo' }])).toEqual({ materiaId: 7, temas: ['Fuerza'] })
    expect(materiaParaArmarle([], [])).toEqual({ materiaId: null, temas: [] })
  })
})
