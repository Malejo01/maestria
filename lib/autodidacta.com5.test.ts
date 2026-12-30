import { describe, expect, it } from 'vitest'
import {
  CUPO_DEL_BASICO_POR_DEFECTO,
  accesoDelBasico,
  cupoDelBasico,
  errorDeGeneracion,
  inicioDelMesAR,
  renuevaEl,
  topeDelBasicoPrendido,
} from './autodidacta'

/** COM5 · El tope mensual del básico gratis: las piezas puras. */
describe('COM5 · la variable del tope y los cupos', () => {
  it('el tope está apagado sin la variable y con cualquier valor que no sea «1»', () => {
    expect(topeDelBasicoPrendido({})).toBe(false)
    expect(topeDelBasicoPrendido({ MAESTRIA_BASICO_TOPE: '' })).toBe(false)
    expect(topeDelBasicoPrendido({ MAESTRIA_BASICO_TOPE: '0' })).toBe(false)
    expect(topeDelBasicoPrendido({ MAESTRIA_BASICO_TOPE: 'si' })).toBe(false)
    expect(topeDelBasicoPrendido({ MAESTRIA_BASICO_TOPE: '1' })).toBe(true)
    expect(topeDelBasicoPrendido({ MAESTRIA_BASICO_TOPE: ' 1 ' })).toBe(true)
  })

  it('sin variables, los cupos son los de Mauro: 1 diagnóstico y 4 prácticas', () => {
    expect(CUPO_DEL_BASICO_POR_DEFECTO).toEqual({ diagnostico: 1, practica: 4 })
    expect(cupoDelBasico({})).toEqual({ diagnostico: 1, practica: 4 })
  })

  it('con las variables en «2» y «6», manda la variable', () => {
    expect(cupoDelBasico({ MAESTRIA_BASICO_DIAGNOSTICOS_POR_MES: '2', MAESTRIA_BASICO_PRACTICAS_POR_MES: '6' })).toEqual({ diagnostico: 2, practica: 6 })
  })

  it('con «-1», «x», vacío, «0» o decimales, los de Mauro (cada variable por separado)', () => {
    for (const malo of ['-1', 'x', '', '0', '2.5', '1e3', '999999']) {
      expect(cupoDelBasico({ MAESTRIA_BASICO_DIAGNOSTICOS_POR_MES: malo, MAESTRIA_BASICO_PRACTICAS_POR_MES: malo })).toEqual({ diagnostico: 1, practica: 4 })
    }
    expect(cupoDelBasico({ MAESTRIA_BASICO_DIAGNOSTICOS_POR_MES: '3', MAESTRIA_BASICO_PRACTICAS_POR_MES: 'x' })).toEqual({ diagnostico: 3, practica: 4 })
  })
})

describe('COM5 · el mes es el calendario argentino', () => {
  it('el 31/1 a las 23:59 y el 1/2 a las 00:01 de Argentina caen en meses distintos (el TZ del test es UTC)', () => {
    const finDeEnero = new Date('2027-02-01T02:59:00Z') // 31/1 23:59 AR
    const inicioDeFebrero = new Date('2027-02-01T03:01:00Z') // 1/2 00:01 AR
    expect(inicioDelMesAR(finDeEnero)).toBe('2027-01-01T00:00:00-03:00')
    expect(inicioDelMesAR(inicioDeFebrero)).toBe('2027-02-01T00:00:00-03:00')
    expect(renuevaEl(finDeEnero)).toBe('2027-02-01')
    expect(renuevaEl(inicioDeFebrero)).toBe('2027-03-01')
  })

  it('diciembre renueva el 1.º de enero del año siguiente', () => {
    expect(renuevaEl(new Date('2026-12-22T15:00:00Z'))).toBe('2027-01-01')
  })
})

describe('COM5 · accesoDelBasico', () => {
  const cupo = { diagnostico: 1, practica: 4 }
  it('con 4 prácticas este mes, no queda ninguna; con 3, queda 1', () => {
    expect(accesoDelBasico({ usosDelMes: { practica: 4 }, cupo })).toEqual({ diagnostico: 1, practica: 0 })
    expect(accesoDelBasico({ usosDelMes: { practica: 3 }, cupo })).toEqual({ diagnostico: 1, practica: 1 })
  })
  it('el segundo diagnóstico del mes no se puede; sin usos queda todo el cupo', () => {
    expect(accesoDelBasico({ usosDelMes: { diagnostico: 1 }, cupo }).diagnostico).toBe(0)
    expect(accesoDelBasico({ usosDelMes: {}, cupo })).toEqual({ diagnostico: 1, practica: 4 })
  })
  it('nunca da negativo si hay más usos que cupo (cupo bajado a mitad de mes)', () => {
    expect(accesoDelBasico({ usosDelMes: { practica: 9, diagnostico: 3 }, cupo })).toEqual({ diagnostico: 0, practica: 0 })
  })
})

describe('COM5 · errorDeGeneracion con el tope del básico', () => {
  it('un 402 con motivo tope_basico es del tipo tope_basico y conserva el texto del servidor', () => {
    const e = errorDeGeneracion({ status: 402, mensaje: 'Ya hiciste las 4 prácticas gratis.', motivo: 'tope_basico' })
    expect(e).toMatchObject({ tipo: 'tope_basico', texto: 'Ya hiciste las 4 prácticas gratis.' })
  })
  it('un 402 de siempre (sin motivo) sigue como «otro»', () => {
    expect(errorDeGeneracion({ status: 402, mensaje: 'Pase' })).toMatchObject({ tipo: 'otro', texto: 'Pase' })
  })
})

import { AUTODIDACTA } from './textos'
describe('COM5 · textos del tope', () => {
  it('quedan no nombra lo que está en 0 y usa siempre cifra', () => {
    expect(AUTODIDACTA.topeDelBasico.quedan(0, 1, '1 de febrero')).toBe('Este mes te queda 1 diagnóstico. El 1 de febrero se renueva.')
    expect(AUTODIDACTA.topeDelBasico.quedan(1, 0, '1 de febrero')).toBe('Este mes te queda 1 práctica gratis. El 1 de febrero se renueva.')
    expect(AUTODIDACTA.topeDelBasico.quedan(1, 1, '1 de febrero')).toBe('Este mes te quedan 1 práctica gratis y 1 diagnóstico. El 1 de febrero se renuevan.')
    expect(AUTODIDACTA.topeDelBasico.quedan(2, 0, '1 de febrero')).not.toMatch(/0 /)
    expect(AUTODIDACTA.topeDelBasico.practica(1, '1 de febrero')).toContain('1 práctica gratis')
  })
  it('E13 · la renovación se dice «El {día} tenés N más»', () => {
    expect(AUTODIDACTA.topeDelBasico.practica(4, '1 de febrero')).toContain('El 1 de febrero tenés 4 más, o seguí ahora con un pase.')
    expect(AUTODIDACTA.topeDelBasico.diagnostico(1, '1 de marzo')).toContain('El 1 de marzo tenés 1 más, o seguí ahora con un pase.')
  })
})
