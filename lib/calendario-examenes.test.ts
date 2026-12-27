import { describe, expect, it } from 'vitest'
import {
  armarEventos,
  armarMes,
  fraseDeDias,
  fechaLarga,
  linkDeTarea,
  resumirTemas,
  temasParaTildar,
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
    flojosPorMateria: { 1: ['Límites', 'Derivadas'] },
  },
  {
    clave: 'u:beto',
    nombre: 'Beto Ruiz',
    examenes: [
      { fecha: '2026-12-12', materiaId: 1, materia: 'Análisis I' },
      { fecha: '2026-12-20', materiaId: 2, materia: 'Física' },
    ],
    flojosPorMateria: { 1: ['Límites'] },
  },
  { clave: 'u:cami', nombre: 'Cami Paz', examenes: [{ fecha: '2026-12-01', materiaId: 1, materia: 'Análisis I' }], flojosPorMateria: {} },
  { clave: 'u:dani', nombre: 'Dani', examenes: [{ fecha: null, materiaId: 1, materia: 'Análisis I' }], flojosPorMateria: {} },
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
  it('toma las fechas de la preparación y los temas flojos por materia', async () => {
    const { alumnosParaCalendario } = await import('./calendario-examenes')
    const r = alumnosParaCalendario([
      {
        clave: 'a',
        nombre: 'Ana',
        flojosPorMateria: { 1: ['Límites'] },
        examenes: [{ preparacion: { fecha: '2026-12-12' }, materiaId: 1, materia: 'Análisis I' }],
      },
    ])
    expect(r[0]).toEqual({ clave: 'a', nombre: 'Ana', examenes: [{ fecha: '2026-12-12', materiaId: 1, materia: 'Análisis I' }], flojosPorMateria: { 1: ['Límites'] } })
  })
})

describe('AP5 · temas flojos, fecha larga y link de práctica', () => {
  it('fechaLarga escribe el día de la semana y el mes', () => {
    expect(fechaLarga('2026-12-10')).toBe('jueves 10 de diciembre')
    expect(fechaLarga('2026-12-06')).toBe('domingo 6 de diciembre')
  })

  it('resumirTemas deja 2 y cuenta el resto', () => {
    expect(resumirTemas(['A', 'B'])).toEqual({ visibles: ['A', 'B'], resto: 0 })
    expect(resumirTemas(['A', 'B', 'C'])).toEqual({ visibles: ['A', 'B'], resto: 1 })
    expect(resumirTemas([])).toEqual({ visibles: [], resto: 0 })
  })

  it('linkDeTarea lleva la materia y los temas flojos (uno por parámetro)', () => {
    expect(linkDeTarea(7, [])).toBe('/teacher?seccion=tareas&armar=1&materia=7')
    expect(linkDeTarea(0, [])).toBe('/teacher?seccion=tareas&armar=1')
    const url = linkDeTarea(7, ['Límites', 'Derivadas, parciales'])
    const q = new URL(url, 'http://x').searchParams
    expect(q.getAll('temas')).toEqual(['Límites', 'Derivadas, parciales'])
    expect(q.get('materia')).toBe('7')
  })

  it('temasParaTildar encuentra los temas de la materia por nombre (sin tildes ni mayúsculas) o por id', () => {
    const unidades = [
      { id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'Límites', completed: false }, { id: 't2', name: 'Derivadas', completed: false }] },
      { id: 'u2', name: 'U2', topics: [{ id: 't3', name: 'Integrales', completed: false }] },
    ]
    expect(temasParaTildar(['limites', 't3', 'Inexistente'], unidades)).toEqual([
      { id: 't1', name: 'Límites' },
      { id: 't3', name: 'Integrales' },
    ])
    expect(temasParaTildar([], unidades)).toEqual([])
  })
})

describe('EQC8.5 · cada examen, los flojos de su materia', () => {
  const alumno = {
    clave: 'u:eva', nombre: 'Eva',
    examenes: [{ fecha: '2026-12-12', materiaId: 2, materia: 'Lengua' }, { fecha: '2026-12-13', materiaId: 0, materia: '' }],
    flojosPorMateria: { 1: ['Fracciones'] },
  }
  it('el de Lengua y el sin materia no heredan el tema de Matemática', () => {
    const { porAlumno, porCurso } = armarEventos([alumno], new Date('2026-12-06T13:00:00Z'))
    expect(porAlumno.map((e) => e.flojos)).toEqual([[], []])
    expect(porCurso.map((e) => e.flojos)).toEqual([[], []])
  })
})
