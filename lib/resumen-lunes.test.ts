import { describe, expect, it } from 'vitest'
import { armarResumenDelLunes, asuntoDelResumen, esLunesEnArgentina, MAXIMO_POR_LISTA, parrafosDelResumen, preheaderDelResumen, resumenLunesPorMailPrendido } from './resumen-lunes'

type Fila = Record<string, unknown>
const fila = (nombre: string, parcial: Fila = {}) => ({ nombre, activo: false, practico: false, intentos: 0, ejercicios: 0, temaMasFlojo: null, ...parcial }) as never
const curso = (nombre: string, entregaron: number, noEntregaron: number, conTarea = true) =>
  ({ grupoId: 1, nombre, materia: 'Mate', tarea: conTarea ? { id: 1, titulo: 'T', materia: 'Mate', temas: [], codigo: 'X', hasta: null } : null, entregaron, noEntregaron, faltan: [] }) as never

describe('el lunes en Argentina (AY1)', () => {
  it('lunes 9:00 en Argentina (12:00 UTC) sí; el domingo a las 22 de allá (lunes 01 UTC) no; el lunes a las 22 de allá (martes 01 UTC) sí', () => {
    expect(esLunesEnArgentina(new Date('2026-12-07T12:00:00Z'))).toBe(true)
    expect(esLunesEnArgentina(new Date('2026-12-07T01:00:00Z'))).toBe(false)
    expect(esLunesEnArgentina(new Date('2026-12-08T01:00:00Z'))).toBe(true)
    expect(esLunesEnArgentina(new Date('2026-12-09T15:00:00Z'))).toBe(false)
  })
})

describe('las válvulas del mail (AY1)', () => {
  it('solo con las dos variables en 1', () => {
    expect(resumenLunesPorMailPrendido({})).toBe(false)
    expect(resumenLunesPorMailPrendido({ MAESTRIA_MAILS_ACTIVOS: '1' })).toBe(false)
    expect(resumenLunesPorMailPrendido({ MAESTRIA_MAIL_RESUMEN_LUNES: '1' })).toBe(false)
    expect(resumenLunesPorMailPrendido({ MAESTRIA_MAILS_ACTIVOS: '1', MAESTRIA_MAIL_RESUMEN_LUNES: 'true' })).toBe(false)
    expect(resumenLunesPorMailPrendido({ MAESTRIA_MAILS_ACTIVOS: '1', MAESTRIA_MAIL_RESUMEN_LUNES: '1' })).toBe(true)
  })
})

describe('armarResumenDelLunes (AY1)', () => {
  it('sin alumnos ni cursos con tarea: nada', () => {
    expect(armarResumenDelLunes({ resumen: { total: 0, filas: [] } })).toBeNull()
    expect(armarResumenDelLunes({ resumen: { total: 0, filas: [] }, cursos: [curso('3.º B', 0, 0, false)] })).toBeNull()
  })

  it('particular: quién practicó (con su tema y «rinde en N días»), quién no y quién no entró', () => {
    const r = armarResumenDelLunes({
      resumen: {
        total: 5,
        filas: [
          fila('Ana Pérez', { alumnoClave: 'alumno-ana', activo: true, practico: true, temaMasFlojo: 'Fracciones: suma' }),
          fila('Juan', { alumnoClave: 'alumno-juan', activo: true, practico: true }),
          fila('Ana López', { alumnoClave: 'alumno-ana2', activo: true, practico: true }),
          fila('Luis'),
          fila('Camila', { todaviaNoEntro: true }),
        ],
      },
      // Dos «Ana»: el examen es de la primera y no se le pega a la otra. El de 9 días es el más lejano de la misma Ana.
      examenesDeLaSemana: [
        { alumnoClave: 'alumno-ana', dias: 3 },
        { alumnoClave: 'alumno-ana', dias: 9 },
        { alumnoClave: 'alumno-juan', dias: 0 },
        { alumnoClave: 'alumno-x', dias: Number.NaN },
      ],
    })
    expect(r).not.toBeNull()
    expect(r?.practicaron.items).toEqual(['Ana: le falta fracciones. Rinde en 3 días.', 'Juan. Rinde hoy.', 'Ana.'])
    expect(r?.sinPracticar.items).toEqual(['Luis'])
    expect(r?.noEntraron.items).toEqual(['Camila'])
    expect(r?.titular).toBe('3 de tus 5 alumnos practicaron esta semana.')
    const parrafos = parrafosDelResumen(r!)
    expect(parrafos).toContain('Todavía no practicaron: Luis.')
    expect(parrafos).toContain('Todavía no entraron con su link: Camila.')
    expect(asuntoDelResumen(r!)).toBe('Esta semana practicaron 3 de tus 5 alumnos')
  })

  it('curso: una línea por curso y sus alumnos no van uno por uno', () => {
    const r = armarResumenDelLunes({
      resumen: { total: 3, filas: [fila('Ana', { activo: true, practico: true, soloParticular: true }), fila('Beto', { soloParticular: false }), fila('Cata', { soloParticular: false })] },
      cursos: [curso('3.º B', 12, 18)],
    })
    expect(r?.cursos).toEqual(['3.º B: 12 entregaron, 18 no.'])
    expect(r?.practicaron.items).toEqual(['Ana.'])
    expect(r?.sinPracticar.items).toEqual([])
    expect(parrafosDelResumen(r!)).toContain('Tus cursos:')
  })

  it('solo cursos: sin titular de alumnos y con asunto de cursos', () => {
    const r = armarResumenDelLunes({ resumen: { total: 1, filas: [fila('Beto', { soloParticular: false })] }, cursos: [curso('3.º B', 1, 1)] })
    expect(r?.titular).toBeNull()
    expect(r?.cursos).toEqual(['3.º B: 1 entregó, 1 no.'])
    expect(asuntoDelResumen(r!)).toBe('Cómo les fue a tus cursos esta semana')
    expect(preheaderDelResumen(r!)).toBe('Cómo les fue a tus cursos con la última tarea.')
  })

  it('nadie practicó: el asunto lo dice', () => {
    const r = armarResumenDelLunes({ resumen: { total: 1, filas: [fila('Luis')] } })
    expect(asuntoDelResumen(r!)).toBe('Esta semana nadie practicó')
  })

  it('recorta las listas largas', () => {
    const filas = Array.from({ length: MAXIMO_POR_LISTA + 3 }, (_, i) => fila(`Alumno${i}`))
    const r = armarResumenDelLunes({ resumen: { total: filas.length, filas } })
    expect(r?.sinPracticar.items).toHaveLength(MAXIMO_POR_LISTA)
    expect(r?.sinPracticar.mas).toBe(3)
    // Una sola vez el punto: «…, Alumno5 y 3 más.», no «más..».
    const frase = parrafosDelResumen(r!).find((l) => l.startsWith('Todavía no practicaron'))
    expect(frase?.endsWith('y 3 más.')).toBe(true)
    expect(frase).not.toContain('..')
  })
})
