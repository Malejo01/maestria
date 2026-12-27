import { describe, expect, it } from 'vitest'
import { erradasPorLaMitad, resumenDeTarea } from './resumen-de-tarea'

const alumno = (intentos: number, extra: { entroDespues?: boolean; porCorregir?: number; userId?: string } = {}) => ({ userId: 'u', intentos, ...extra })

describe('EQD6.1 · el resumen de una tarea', () => {
  it('cuenta entregas y faltantes como la tarjeta y «Para hoy»: quien llegó después del vencimiento no falta', () => {
    const r = resumenDeTarea([alumno(1), alumno(2), alumno(0), alumno(0, { entroDespues: true })], [{}, { entroDespues: true }])
    expect(r).toMatchObject({ entregaron: 2, faltan: 2 })
  })
  it('lo que falta corregir se suma como en el informe impreso, y dice si es de una sola persona', () => {
    expect(resumenDeTarea([alumno(1, { porCorregir: 1, userId: 'a' }), alumno(1, { porCorregir: 2, userId: 'b' })], [])).toMatchObject({ porCorregir: 3, unico: null })
    expect(resumenDeTarea([alumno(1, { porCorregir: 2, userId: 'a' }), alumno(1)], [])).toMatchObject({ porCorregir: 2, unico: 'a' })
    expect(resumenDeTarea([alumno(1)], [])).toMatchObject({ porCorregir: 0, unico: null })
  })
  it('se erró mucho la que erró la mitad o más', () => {
    expect(erradasPorLaMitad([{ erraron: 6, de: 8 }, { erraron: 4, de: 8 }, { erraron: 1, de: 8 }])).toBe(2)
    expect(erradasPorLaMitad([])).toBe(0)
  })
})
