import { describe, expect, it } from 'vitest'
import {
  armarEventos,
  armarMes,
  fraseDeDias,
  mesDe,
  mesesAdelante,
  type AlumnoParaCalendario,
} from './calendario-examenes'

// 6/12/2026 12:00 en Argentina (UTC-3).
const AHORA = new Date('2026-12-06T15:00:00Z')

const alumnos: AlumnoParaCalendario[] = [
  {
    clave: 'u:ana',
    nombre: 'Ana Gómez',
    examenes: [{ fecha: '2026-12-12', materiaId: 1, materia: 'Análisis I' }],
    flojos: ['Límites', 'Derivadas'],
  },
  {
    clave: 'u:beto',
    nombre: 'Beto Ruiz',
    examenes: [
      { fecha: '2026-12-12', materiaId: 1, materia: 'Análisis I' },
      { fecha: '2026-12-20', materiaId: 2, materia: 'Física' },
    ],
    flojos: ['Límites'],
  },
  { clave: 'u:cami', nombre: 'Cami Paz', examenes: [{ fecha: '2026-12-01', materiaId: 1, materia: 'Análisis I' }], flojos: [] },
  { clave: 'u:dani', nombre: 'Dani', examenes: [{ fecha: null, materiaId: 1, materia: 'Análisis I' }], flojos: [] },
]

describe('fraseDeDias', () => {
  it('hoy, mañana y N días', () => {
    expect(fraseDeDias(0)).toBe('Hoy')
    expect(fraseDeDias(1)).toBe('Mañana')
    expect(fraseDeDias(6)).toBe('Faltan 6 días')
  })
})

describe('armarEventos', () => {
  const { porAlumno, porCurso } = armarEventos(alumnos, AHORA)

  it('por alumno: solo lo que viene, ordenado, con los días en hora de Argentina', () => {
    expect(porAlumno.map((e) => [e.titulo, e.fecha, e.dias])).toEqual([
      ['Ana Gómez', '2026-12-12', 6],
      ['Beto Ruiz', '2026-12-12', 6],
      ['Beto Ruiz', '2026-12-20', 14],
    ])
    expect(porAlumno[0].flojos).toEqual(['Límites', 'Derivadas'])
    expect(porAlumno[0].materiaId).toBe(1)
  })

  it('por curso: agrupa por materia y fecha, con los alumnos y los temas flojos más repetidos', () => {
    expect(porCurso).toHaveLength(2)
    expect(porCurso[0]).toMatchObject({ titulo: 'Análisis I', fecha: '2026-12-12', dias: 6, alumnos: ['Ana Gómez', 'Beto Ruiz'], materiaId: 1 })
    expect(porCurso[0].flojos).toEqual(['Límites', 'Derivadas'])
    expect(porCurso[1]).toMatchObject({ titulo: 'Física', alumnos: ['Beto Ruiz'] })
  })

  it('a las 23:30 de Argentina todavía es el mismo día', () => {
    const tarde = new Date('2026-12-12T02:30:00Z') // 11/12 23:30 ART
    expect(armarEventos(alumnos, tarde).porAlumno[0].dias).toBe(1)
  })

  it('hoy cuenta como 0', () => {
    expect(armarEventos(alumnos, new Date('2026-12-12T15:00:00Z')).porAlumno[0].dias).toBe(0)
  })
})

describe('meses', () => {
  it('mesDe y mesesAdelante cruzan el año', () => {
    expect(mesDe('2026-12-06')).toEqual({ anio: 2026, mes: 12 })
    expect(mesesAdelante({ anio: 2026, mes: 12 }, 1)).toEqual({ anio: 2027, mes: 1 })
    expect(mesesAdelante({ anio: 2026, mes: 1 }, -1)).toEqual({ anio: 2025, mes: 12 })
  })

  it('armarMes: semanas de lunes a domingo, con los eventos en su día', () => {
    const { porAlumno } = armarEventos(alumnos, AHORA)
    const semanas = armarMes({ anio: 2026, mes: 12 }, porAlumno, '2026-12-06')
    // 1/12/2026 es martes: la primera semana arranca el lunes 30/11.
    expect(semanas[0][0]).toMatchObject({ fecha: '2026-11-30', delMes: false })
    expect(semanas[0][1]).toMatchObject({ fecha: '2026-12-01', delMes: true, dia: 1 })
    expect(semanas.every((s) => s.length === 7)).toBe(true)
    const celdas = semanas.flat()
    expect(celdas.find((c) => c.fecha === '2026-12-06')?.esHoy).toBe(true)
    expect(celdas.find((c) => c.fecha === '2026-12-12')?.eventos).toHaveLength(2)
    expect(celdas.find((c) => c.fecha === '2026-12-20')?.eventos).toHaveLength(1)
    expect(celdas.find((c) => c.fecha === '2026-12-13')?.eventos).toHaveLength(0)
  })
})

describe('alumnosParaCalendario', () => {
  it('toma las fechas de la preparación y solo los temas flojos', async () => {
    const { alumnosParaCalendario } = await import('./calendario-examenes')
    const r = alumnosParaCalendario([
      {
        clave: 'a',
        nombre: 'Ana',
        chips: [
          { tema: 'Límites', estado: 'flojo' },
          { tema: 'Rectas', estado: 'dominado' },
        ],
        examenes: [{ preparacion: { fecha: '2026-12-12' }, materiaId: 1, materia: 'Análisis I' }],
      },
    ])
    expect(r[0]).toEqual({ clave: 'a', nombre: 'Ana', examenes: [{ fecha: '2026-12-12', materiaId: 1, materia: 'Análisis I' }], flojos: ['Límites'] })
  })
})
