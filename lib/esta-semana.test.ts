import { REPORTE_DOS } from '@/lib/textos'
import { describe, expect, it } from 'vitest'
import { partesDelAlumno, renglonDelAlumno, resumenDeLaSemana, temaParaFrase, textoParaCopiar, type AlumnoDeLaSemana } from './esta-semana'

const alumno = (nombre: string, parcial: Partial<AlumnoDeLaSemana> = {}): AlumnoDeLaSemana => ({
  nombre,
  intentos: 0,
  ejercicios: 0,
  correctas: 0,
  calificadas: 0,
  temaMasFlojo: null,
  ...parcial,
})
const AHORA = new Date('2026-11-27T15:00:00')

describe('resumenDeLaSemana (AB5)', () => {
  it('sin alumnos: lo dice y no inventa nada', () => {
    const r = resumenDeLaSemana([])
    expect(r).toMatchObject({ total: 0, practicaron: 0, nadie: false })
    expect(r.frase).toBe('Todavía no tenés alumnos en tus grupos.')
    expect(textoParaCopiar(r, AHORA)).toBe('Esta semana en MaestrIA (del 20/11 al 27/11)\nTodavía no tenés alumnos en tus grupos.')
  })

  it('un alumno que practicó', () => {
    const r = resumenDeLaSemana([alumno('Juan Pérez', { intentos: 2, ejercicios: 12, correctas: 7, calificadas: 12, temaMasFlojo: 'Logaritmos: propiedades' })])
    expect(r.frase).toBe('Tu alumno practicó esta semana. A Juan le falta logaritmos.')
    expect(renglonDelAlumno(r.filas[0])).toBe('Juan practicó 12 ejercicios, 58 % de aciertos. Le falta: logaritmos.')
  })

  it('un alumno que no practicó: nadie, y se ofrece reenviar el link', () => {
    const r = resumenDeLaSemana([alumno('Ana', { temaMasFlojo: 'Funciones' })])
    expect(r.nadie).toBe(true)
    expect(r.frase).toBe('Nadie practicó todavía. ¿Les reenviás el link?')
    expect(renglonDelAlumno(r.filas[0])).toBe('Ana: no practicó.')
  })

  it('AQ2 · quien todavía no entró no «dejó de practicar»: el titular y el renglón lo dicen', () => {
    const uno = resumenDeLaSemana([alumno('Ana', { todaviaNoEntro: true })])
    expect(uno.frase).toBe(REPORTE_DOS.todaviaNoEntro.uno)
    expect(renglonDelAlumno(uno.filas[0])).toBe(REPORTE_DOS.todaviaNoEntro.renglon('Ana'))
    const varios = resumenDeLaSemana([alumno('Ana', { todaviaNoEntro: true }), alumno('Beto', { todaviaNoEntro: true })])
    expect(varios.frase).toBe(REPORTE_DOS.todaviaNoEntro.varios(2))
    // Uno entró y no practicó: sigue siendo «nadie practicó».
    const mezcla = resumenDeLaSemana([alumno('Ana', { todaviaNoEntro: true }), alumno('Beto')])
    expect(mezcla.frase).toBe('Nadie practicó todavía. ¿Les reenviás el link?')
  })

  it('AQ2 · «Tareas: 1 de 2 entregadas», con o sin nota; sin entregas no hay línea', () => {
    const conNota = resumenDeLaSemana([alumno('Ana', { intentos: 1, notaDeTareas: 8, tareasAsignadas: 2, tareasEntregadas: 1 })]).filas[0]
    expect(partesDelAlumno(conNota)).toEqual(['Tareas de esta semana: 1 de 2 entregadas, nota 8,0'])
    expect(renglonDelAlumno(conNota)).toBe('Ana: Tareas de esta semana: 1 de 2 entregadas, nota 8,0.')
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
    expect(r.frase).toBe('1 de tus 2 alumnos practicó esta semana. A Sofía le falta ecuaciones.')
  })

  it('varios, con alumnos sin intentos: «3 de tus 4» y nombra al de menor porcentaje con un tema flojo', () => {
    const r = resumenDeLaSemana([
      alumno('Juan', { intentos: 1, ejercicios: 5, correctas: 2, calificadas: 5, temaMasFlojo: 'Logaritmos' }),
      alumno('Ana', { intentos: 3, ejercicios: 20, correctas: 18, calificadas: 20, temaMasFlojo: 'Funciones' }),
      alumno('Pedro', { intentos: 1, ejercicios: 10, correctas: 10, calificadas: 10 }),
      alumno('Lucía'),
    ])
    expect(r.practicaron).toBe(3)
    expect(r.frase).toBe('3 de tus 4 alumnos practicaron esta semana. A Juan le falta logaritmos.')
    expect(textoParaCopiar(r, AHORA).split('\n')).toEqual([
      'Esta semana en MaestrIA (del 20/11 al 27/11)',
      '3 de tus 4 alumnos practicaron esta semana. A Juan le falta logaritmos.',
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
    expect(renglonDelAlumno(r.filas[0])).toBe('Juan: Tareas de esta semana: nota 8,0. Practicó 12 ejercicios, 50 % de aciertos.')
    expect(r.filas[0]).toMatchObject({ notaDeTareas: 8, porcentajePractica: 50 })
  })

  it('con sólo tareas no inventa una práctica', () => {
    const r = resumenDeLaSemana([alumno('Ana', { intentos: 1, notaDeTareas: 9 })])
    expect(renglonDelAlumno(r.filas[0])).toBe('Ana: Tareas de esta semana: nota 9,0.')
    expect(r.filas[0].porcentajePractica).toBeNull()
  })
})

describe('AK3 · las dos líneas de «Esta semana»', () => {
  it('una línea por población, con la nota igual que en el resto de las pantallas', () => {
    const r = resumenDeLaSemana([alumno('Sofía', { intentos: 3, ejercicios: 20, correctas: 10, calificadas: 20, notaDeTareas: 1.7 })])
    expect(partesDelAlumno(r.filas[0])).toEqual(['Tareas de esta semana: nota 1,7', 'Práctica: 20 ejercicios esta semana'])
  })

  it('sólo práctica o sólo tareas: una sola línea', () => {
    expect(partesDelAlumno(resumenDeLaSemana([alumno('A', { intentos: 1, ejercicios: 1 })]).filas[0])).toEqual(['Práctica: 1 ejercicio esta semana'])
    expect(partesDelAlumno(resumenDeLaSemana([alumno('B', { intentos: 1, notaDeTareas: 8 })]).filas[0])).toEqual(['Tareas de esta semana: nota 8,0'])
  })
})

describe('AK3 · el titular cuenta sólo la práctica propia', () => {
  it('quien sólo hizo una tarea no cuenta como «practicó», pero tampoco como «no hizo nada»', () => {
    const r = resumenDeLaSemana([alumno('Ana', { intentos: 1, notaDeTareas: 9 }), alumno('Bruno')])
    expect(r.practicaron).toBe(0)
    expect(r.conActividad).toBe(1)
    expect(r.nadie).toBe(false)
    expect(r.frase).toBe('Nadie practicó por su cuenta esta semana.')
  })

  it('con práctica de por medio, «1 de tus 2 alumnos practicó» y la tarea no suma', () => {
    const r = resumenDeLaSemana([alumno('Ana', { intentos: 2, ejercicios: 5 }), alumno('Bruno', { intentos: 1, notaDeTareas: 7 })])
    expect(r.frase).toBe('1 de tus 2 alumnos practicó esta semana.')
  })
})
