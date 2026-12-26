import { describe, expect, it } from 'vitest'
import { anioEnAR, diaDeLaSemanaEnAR, diaEnAR, fechaCompletaAR, fechaCortaAR, fechaDeDiaAR, fechaHoraCortaAR, fechaLargaDeDiaAR, sumarDias } from './fecha-ar'
import { diasDesde, haceCuanto } from './alumnos-docente'

// Datos ficticios. 23:30 en Argentina (UTC-3) del 7/12 es 02:30 UTC del 8/12.
const INTENTO = '2026-12-08T02:30:00.000Z'

describe('BD4 · fechas en hora de Argentina', () => {
  it('un intento de las 23:30 hora AR es del 7/12, aunque el servidor esté en UTC', () => {
    expect(fechaCortaAR(INTENTO)).toBe('7/12')
    expect(fechaCortaAR(new Date(INTENTO))).toBe('7/12')
  })
  it('el día calendario no depende de la zona de quien corre el código', () => {
    expect(diaEnAR(new Date(INTENTO))).toBe(Date.UTC(2026, 11, 7))
    expect(diaEnAR(new Date('2026-12-08T03:00:00.000Z'))).toBe(Date.UTC(2026, 11, 8))
  })
  it('«hace cuánto» cuenta días de Argentina: 23:30 de ayer, visto a las 10:00 de hoy, es «ayer»', () => {
    const ahora = new Date('2026-12-08T13:00:00.000Z') // 10:00 AR del 8/12
    expect(diasDesde(new Date(INTENTO), ahora)).toBe(1)
    expect(haceCuanto(new Date(INTENTO), ahora)).toBe('ayer')
  })
})

describe('BE6 · fecha y hora cortas', () => {
  it('«7 dic · 23:30» en hora de Argentina, 24 h', () => {
    expect(fechaHoraCortaAR(INTENTO)).toBe('7 dic · 23:30')
    expect(fechaHoraCortaAR('2026-12-07T17:18:00.000Z')).toBe('7 dic · 14:18')
  })
  it('con una fecha inválida devuelve vacío', () => {
    expect(fechaHoraCortaAR('no es fecha')).toBe('')
    expect(fechaHoraCortaAR('')).toBe('')
  })
})

describe('LS350 · fecha completa, año y día de la semana en Argentina', () => {
  // 23:30 AR del jueves 31/12/2026 = 02:30 UTC del viernes 1/1/2027.
  const FIN_DE_ANIO = new Date('2027-01-01T02:30:00.000Z')
  it('a las 23:30 de Argentina sigue siendo el día, el año y el día de la semana de Argentina', () => {
    expect(fechaCompletaAR(FIN_DE_ANIO)).toBe('31/12/2026')
    expect(anioEnAR(FIN_DE_ANIO)).toBe(2026)
    expect(diaDeLaSemanaEnAR(FIN_DE_ANIO)).toBe(4) // jueves
  })
  it('una fecha inválida da vacío', () => {
    expect(fechaCompletaAR('no es fecha')).toBe('')
  })
})

describe('LS335 · fechas unificadas', () => {
  it('fechaCompletaAR: día/mes/año en hora de Argentina', () => {
    expect(fechaCompletaAR('2026-12-08T02:30:00Z')).toBe('7/12/2026')
    expect(fechaCompletaAR('2026-12-08T12:00:00Z')).toBe('8/12/2026')
  })
  it('fechaDeDiaAR: «8 de diciembre de 2026» desde AAAA-MM-DD', () => {
    expect(fechaDeDiaAR('2026-12-08')).toBe('8 de diciembre de 2026')
  })
  it('fechaLargaDeDiaAR: «8 de diciembre», sin año', () => {
    expect(fechaLargaDeDiaAR('2026-12-08')).toBe('8 de diciembre')
  })
})

// LS441 · Una tarea que vence a las 23:30 de Argentina (02:30 UTC del día siguiente) no puede mostrar el día siguiente.
// Corre con el servidor en UTC (Vercel) y con el de quien la mira, sea cual sea: todos los formatos llevan la zona fija.
describe('LS441 · todos los formatos son de Argentina, también cerca de la medianoche', () => {
  const VENCE = '2026-12-08T02:30:00.000Z' // lunes 7/12, 23:30 en Argentina
  const ANTES = '2026-12-08T02:59:59.000Z'
  const DESPUES = '2026-12-08T03:00:00.000Z' // martes 8/12, 00:00 en Argentina

  it('cada formato dice el 7 de diciembre', async () => {
    const m = await import('./fecha-ar')
    expect(m.fechaCortaAR(VENCE)).toBe('7/12')
    expect(m.fechaCortaConCeroAR(VENCE)).toBe('07/12')
    expect(m.fechaConCeroYAnioAR(VENCE)).toBe('07/12/2026')
    expect(m.fechaCompletaAR(VENCE)).toBe('7/12/2026')
    expect(m.fechaLargaAR(VENCE)).toBe('7 de diciembre')
    expect(m.fechaLargaConAnioAR(VENCE)).toBe('7 de diciembre de 2026')
    expect(m.horaAR(VENCE)).toBe('23:30')
    expect(m.diaIsoAR(new Date(VENCE))).toBe('2026-12-07')
    const completa = m.fechaYHoraNumAR(VENCE)
    expect(completa).toContain('7/12/26')
    expect(completa).toContain('23:30')
  })

  it('el cambio de día es a las 00:00 de Argentina, no a las 00:00 UTC', async () => {
    const m = await import('./fecha-ar')
    expect(m.fechaCortaAR(ANTES)).toBe('7/12')
    expect(m.fechaCortaAR(DESPUES)).toBe('8/12')
    expect(m.diaIsoAR(new Date(DESPUES))).toBe('2026-12-08')
  })

  it('una zona pedida a propósito se respeta (las etiquetas de tareas usan la del navegador)', async () => {
    const m = await import('./fecha-ar')
    expect(m.horaAR(VENCE, 'UTC')).toBe('02:30')
    expect(m.fechaCortaAR(VENCE, 'UTC')).toBe('8/12')
  })

  it('un día AAAA-MM-DD se lee entero, sea cual sea la zona de quien lo mira', async () => {
    const m = await import('./fecha-ar')
    expect(m.fechaCompletaDeDiaAR('2026-12-07')).toBe('7/12/2026')
    expect(m.diaDeSemanaCortoDeDiaAR('2026-12-07')).toBe('lun')
    expect(m.diaDeSemanaLargoDeDiaAR('2026-12-07')).toBe('lunes')
  })

  it('una fecha inválida da vacío en los que lo prometen', async () => {
    const m = await import('./fecha-ar')
    expect(m.fechaCortaConCeroAR('no es fecha')).toBe('')
    expect(m.fechaYHoraNumAR('no es fecha')).toBe('')
  })
})

describe('EQB5.2 · sumarDias', () => {
  it('suma dentro del mes y cruza fin de mes', () => {
    expect(sumarDias('2026-12-22', 3)).toBe('2026-12-25')
    expect(sumarDias('2026-02-27', 3)).toBe('2026-03-02')
  })
  it('cruza fin de año', () => {
    expect(sumarDias('2026-12-30', 3)).toBe('2027-01-02')
  })
  it('n negativo resta, también cruzando mes y año', () => {
    expect(sumarDias('2027-01-01', -1)).toBe('2026-12-31')
    expect(sumarDias('2026-03-01', -1)).toBe('2026-02-28')
  })
  it('n = 0 devuelve el mismo día; año bisiesto', () => {
    expect(sumarDias('2026-12-22', 0)).toBe('2026-12-22')
    expect(sumarDias('2028-02-28', 1)).toBe('2028-02-29')
  })
})
