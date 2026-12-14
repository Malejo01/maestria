/**
 * LS476 · «Hoy», «vencida» y «faltan N días» con el servidor en UTC (Vercel) cerca de la medianoche de Argentina.
 * Las 23:00 de Argentina son las 02:00Z del día siguiente: una cuenta hecha con el día UTC diría «ayer» o «mañana».
 * `TZ` se fija antes de crear ninguna fecha: lo que dependa de la zona del proceso lo va a notar.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { assignmentState } from '@/lib/classrooms'
import { diasHasta, hoyArgentino } from '@/lib/preparacion'
import { diasHastaElExamen, fechaDeExamenValida } from '@/lib/autodidacta'
import { diasDesde } from '@/lib/alumnos-docente'
import { diasHastaExamen } from '@/lib/fichas'
import { lunesDe } from '@/lib/aviso-semanal'
import { esLunesEnArgentina } from '@/lib/resumen-lunes'
import { fechaCortaAR, fechaHoraCortaAR, horaAR } from '@/lib/fecha-ar'
import { inicioDelDiaArgentino } from '@/lib/mails-seguimiento'

const ZONA_ANTES = process.env.TZ
beforeAll(() => {
  process.env.TZ = 'UTC'
})
afterAll(() => {
  if (ZONA_ANTES === undefined) delete process.env.TZ
  else process.env.TZ = ZONA_ANTES
})

/** 23:00 del lunes 7/12/2026 en Argentina = 02:00Z del martes 8/12. */
const LUNES_23_AR = new Date('2026-12-08T02:00:00Z')
/** 00:30 del martes 8/12 en Argentina = 03:30Z. */
const MARTES_0030_AR = new Date('2026-12-08T03:30:00Z')

describe('LS476 · con TZ=UTC', () => {
  it('el proceso corre en UTC (si no, el test no prueba lo que dice)', () => {
    expect(new Date(2026, 11, 8, 12).getTimezoneOffset()).toBe(0)
  })

  it('la tarea que vence «hoy» a las 23:30 de Argentina sigue disponible a las 23:00 y vence pasadas las 23:30', () => {
    const tarea = { opensAt: null, dueAt: '2026-12-08T02:30:00Z', maxAttempts: null } // lunes 23:30 AR
    expect(assignmentState(tarea, 0, LUNES_23_AR)).toBe('disponible')
    expect(assignmentState(tarea, 0, new Date('2026-12-08T02:31:00Z'))).toBe('vencida')
  })

  it('la que abre el martes a las 00:00 de Argentina sigue programada a las 23:00 del lunes', () => {
    const tarea = { opensAt: '2026-12-08T03:00:00Z', dueAt: null, maxAttempts: null }
    expect(assignmentState(tarea, 0, LUNES_23_AR)).toBe('programada')
    expect(assignmentState(tarea, 0, MARTES_0030_AR)).toBe('disponible')
  })

  it('hoy es el día de Argentina, no el de UTC', () => {
    expect(hoyArgentino(LUNES_23_AR)).toBe('2026-12-07')
    expect(hoyArgentino(MARTES_0030_AR)).toBe('2026-12-08')
  })

  it('«faltan N días» para un examen se cuenta desde el día de Argentina', () => {
    expect(diasHasta('2026-12-08', LUNES_23_AR)).toBe(1)
    expect(diasHastaElExamen(LUNES_23_AR, '2026-12-08')).toBe(1)
    expect(diasHastaExamen('2026-12-08', LUNES_23_AR)).toBe(1)
    expect(diasHastaElExamen(LUNES_23_AR, '2026-12-07')).toBe(0)
  })

  it('un examen de «hoy» (día de Argentina) sigue siendo una fecha válida a las 23:00', () => {
    expect(fechaDeExamenValida('2026-12-07', LUNES_23_AR)).toBe(true)
    expect(fechaDeExamenValida('2026-12-06', LUNES_23_AR)).toBe(false)
  })

  it('«practicó hoy» y «ayer» cuentan días de Argentina', () => {
    expect(diasDesde(new Date('2026-12-07T20:00:00Z'), LUNES_23_AR)).toBe(0) // 17:00 AR del mismo lunes
    expect(diasDesde(new Date('2026-12-07T02:00:00Z'), LUNES_23_AR)).toBe(1) // 23:00 AR del domingo
  })

  it('el lunes de la semana y «hoy es lunes» son de Argentina', () => {
    expect(lunesDe(LUNES_23_AR)).toBe('2026-12-07')
    expect(esLunesEnArgentina(LUNES_23_AR)).toBe(true)
    expect(esLunesEnArgentina(new Date('2026-12-07T01:00:00Z'))).toBe(false) // domingo 22:00 AR
    expect(esLunesEnArgentina(new Date('2026-12-08T03:30:00Z'))).toBe(false) // martes 00:30 AR
  })

  it('el inicio del día argentino es 03:00Z, también a las 23:00 AR', () => {
    expect(new Date(inicioDelDiaArgentino(LUNES_23_AR)).toISOString()).toBe('2026-12-07T03:00:00.000Z')
  })

  it('el texto es el mismo que daría el navegador en Argentina', () => {
    expect(fechaCortaAR(LUNES_23_AR)).toBe('7/12')
    expect(horaAR(LUNES_23_AR)).toBe('23:00')
    expect(fechaHoraCortaAR(LUNES_23_AR)).toBe('7 dic · 23:00')
  })
})
