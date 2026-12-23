import { describe, expect, it } from 'vitest'
import { armarCsv } from '@/lib/csv-seguro'
import { nombreDeArchivo } from '@/lib/nombre-de-archivo'
import { PAGINA_DEL_GRUPO } from '@/lib/textos'
import { filasDelCsv, notaCsv, tareasConColumna } from './planilla-del-grupo'
import type { AlumnoDelInforme, TareaDelInforme } from './use-informe-del-grupo'

const T = PAGINA_DEL_GRUPO.planilla

const alumno = (nombre: string, notas?: Record<string, number>): AlumnoDelInforme => ({
  memberId: 1, userId: nombre, displayName: nombre, isVerified: true, joinedAt: '', attemptCount: 1,
  averageScore: 7.5, bestScore: 8, passedCount: 1, tareasHechas: 1, ejerciciosPractica: 0, lastAttemptAt: null, weakTopics: [], notasPorTarea: notas,
})
const tarea = (id: number, title: string, extra: Partial<TareaDelInforme> = {}): TareaDelInforme => ({
  id, title, questionCount: 5, opensAt: null, dueAt: null, maxAttempts: null, submittedCount: 0, pendingCount: 0, attemptCount: 0, averageScore: null, ...extra,
})

describe('CSV de notas del grupo · EQB4.2', () => {
  it('EQB5.4 · títulos repetidos llevan la fecha de la tarea; los únicos quedan igual', () => {
    const tareas = [
      tarea(3, 'Única'),
      tarea(2, 'Tarea 1', { opensAt: '2026-12-15T15:00:00.000Z' }),
      tarea(1, 'Tarea 1', { opensAt: '2026-12-12T15:00:00.000Z' }),
    ]
    expect(filasDelCsv([alumno('Ana')], tareas)[0].slice(T.columnas.length)).toEqual(['Tarea 1 (12/12)', 'Tarea 1 (15/12)', 'Única'])
  })

  it('EQB5.4 · mismo título y sin fecha: lleva su número', () => {
    const h = filasDelCsv([alumno('Ana')], [tarea(2, 'Tarea 1'), tarea(1, 'Tarea 1')])[0].slice(T.columnas.length)
    expect(h).toEqual(['Tarea 1 (#1)', 'Tarea 1 (#2)'])
  })

  it('«Verificado» pasa a «Entró con cuenta»', () => {
    expect(T.columnas[1]).toBe('Entró con cuenta')
    expect(T.columnas).not.toContain('Verificado')
  })

  it('una columna por tarea después de las de siempre, con la mejor nota', () => {
    // La API trae la más nueva primero.
    const tareas = [tarea(11, 'Tarea 2'), tarea(10, 'Tarea 1')]
    const filas = filasDelCsv([alumno('Ana', { '10': 8.5, '11': 6 }), alumno('Beto', { '10': 10 })], tareas)
    expect(filas[0]).toEqual([...T.columnas, 'Tarea 1', 'Tarea 2'])
    expect(filas[1].slice(0, T.columnas.length)).toEqual(filasDelCsv([alumno('Ana')])[1])
    expect(filas[1].slice(T.columnas.length)).toEqual(['8,5', '6,0'])
    expect(filas[2].slice(T.columnas.length)).toEqual(['10', ''])
  })

  it('EQB9.8 · la nota del CSV es la de la pantalla y la del mensaje: coma, un decimal, «10» sin decimal', async () => {
    const { formatScore } = await import('@/components/classroom-report-parts')
    const { notaParaMensaje } = await import('@/lib/mensajes-whatsapp')
    for (const n of [0, 5, 6.25, 7.5, 8, 9.96, 10]) {
      expect(notaCsv(n)).toBe(formatScore(n, false))
      expect(notaParaMensaje(n)).toBe(`${notaCsv(n)} de 10`)
    }
    expect(notaCsv(9.96)).toBe('10')
    expect(notaCsv(8)).toBe('8,0')
    expect(notaCsv(null)).toBe('')
  })

  it('sin tareas, el archivo es el de antes', () => {
    expect(filasDelCsv([alumno('Ana')])[0]).toEqual([...T.columnas])
  })

  it('no hay columna para diagnósticos, individuales ni tareas de varios', () => {
    const ids = tareasConColumna([tarea(1, 'D', { tipo: 'diagnostico' }), tarea(2, 'I', { individual: true }), tarea(3, 'V', { deVarios: true }), tarea(4, 'Normal', { tipo: 'tarea' })]).map((t) => t.id)
    expect(ids).toEqual([4])
  })

  it('EQB34.1 · particular: las tareas sueltas que alguien hizo van en columnas al final; en curso, no', () => {
    const tareas = [
      tarea(4, 'Para varios', { deVarios: true }),
      tarea(3, 'Nadie la hizo', { individual: true }),
      tarea(2, 'Solo de Ana', { individual: true }),
      tarea(5, 'Diagnóstico suelto', { individual: true, tipo: 'diagnostico' }),
      tarea(1, 'Del grupo'),
    ]
    const alumnos = [alumno('Ana', { '1': 7, '2': 9, '5': 4 }), alumno('Beto', { '4': 6 })]
    const filas = filasDelCsv(alumnos, tareas, true)
    expect(filas[0].slice(T.columnas.length)).toEqual(['Del grupo', 'Solo de Ana', 'Para varios'])
    expect(filas[1].slice(T.columnas.length)).toEqual(['7,0', '9,0', ''])
    expect(filas[2].slice(T.columnas.length)).toEqual(['', '', '6,0'])
    expect(filasDelCsv(alumnos, tareas)[0].slice(T.columnas.length)).toEqual(['Del grupo'])
  })

  it('EQB34.1b · una suelta con el título de una del grupo lleva la fecha; la del grupo queda como estaba', () => {
    const tareas = [
      tarea(2, 'Tarea 1', { individual: true, opensAt: '2026-12-15T15:00:00.000Z' }),
      tarea(1, 'Tarea 1', { opensAt: '2026-12-12T15:00:00.000Z' }),
    ]
    expect(filasDelCsv([alumno('Ana', { '2': 9 })], tareas, true)[0].slice(T.columnas.length)).toEqual(['Tarea 1', 'Tarea 1 (15/12)'])
  })

  it('el CSV sigue neutralizando fórmulas, también en el título de la tarea', () => {
    const csv = armarCsv(filasDelCsv([alumno('=HYPERLINK("x")', { '1': 7 })], [tarea(1, '=SUMA(A1)')]))
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
    expect(csv).toContain(`"'=SUMA(A1)"`)
  })

  it('el nombre del archivo: notas-eqb-2-a.csv', () => {
    expect(`notas-${nombreDeArchivo('EQB 2º A', 'grupo')}.csv`).toBe('notas-eqb-2-a.csv')
  })
})

describe('EQB36.1b · el CSV con una tarea que espera corrección', () => {
  it('dice «Falta corregir», y la que no hizo queda vacía', () => {
    const alumno = { memberId: 1, userId: 'u', displayName: 'Ana', isVerified: true, joinedAt: '', attemptCount: 1, tareasHechas: 1, averageScore: null, bestScore: null, passedCount: 0, lastAttemptAt: null, weakTopics: [], notasPorTarea: { '10': null } }
    const tarea = (id: number) => ({ id, title: `T${id}`, tipo: 'tarea', individual: false, deVarios: false, opensAt: null, dueAt: null })
    const [encabezado, fila] = filasDelCsv([alumno], [tarea(10), tarea(11)] as never)
    expect(fila[encabezado.indexOf('T10')]).toBe('Falta corregir')
    expect(fila[encabezado.indexOf('T11')]).toBe('')
  })
})

describe('EQB37.1 · promedio y mejor de quien espera corrección (CSV y hoja impresa)', () => {
  const base = { memberId: 1, userId: 'u', displayName: 'Ana', isVerified: true, joinedAt: '', attemptCount: 0, tareasHechas: 0, averageScore: null, bestScore: null, passedCount: 0, lastAttemptAt: null, weakTopics: [] }

  it('con entregas sin nota dice «Falta corregir»; quien no hizo nada queda vacío', () => {
    const [encabezado, ana, beto] = filasDelCsv([{ ...base, tareasHechas: 1, attemptCount: 1 }, { ...base, memberId: 2, displayName: 'Beto' }])
    expect(encabezado.length).toBe(ana.length)
    expect(ana.slice(3, 5)).toEqual(['Falta corregir', 'Falta corregir'])
    expect(beto.slice(3, 5)).toEqual(['', ''])
  })
})
