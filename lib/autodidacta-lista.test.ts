import { describe, expect, it } from 'vitest'
import { diasDesde, lineaDeHoy, tarjetaDeMateria } from './autodidacta-lista'

const AHORA = new Date('2026-12-20T15:00:00Z')
const haceDias = (n: number) => new Date(AHORA.getTime() - n * 86_400_000).toISOString()
const base = { temasTotal: 103, bien: 0, hayResultados: true, practicados: 12, hoy: { temas: ['Límites', 'Derivadas'], simulacro: false }, ultimaPractica: haceDias(3) }

describe('CD3 · la tarjeta de la materia en la lista', () => {
  it('con resultados de hace 3 días: línea de hoy, «Practicar hoy», última práctica y «Practicaste X de Y»', () => {
    expect(tarjetaDeMateria(base, AHORA)).toEqual({
      lineaDeHoy: 'Hoy: Límites · Derivadas',
      puedePracticarHoy: true,
      ultima: 'Última práctica: hace 3 días',
      progreso: 'Practicaste 12 de 103 temas',
    })
  })
  it('nunca dice «0 de N temas en Bien»', () => {
    expect(tarjetaDeMateria(base, AHORA).progreso).not.toMatch(/en Bien/)
    expect(tarjetaDeMateria({ ...base, practicados: 0 }, AHORA).progreso).toBeNull()
  })
  it('con al menos el 25 % de lo practicado en Bien, lo suma', () => {
    expect(tarjetaDeMateria({ ...base, bien: 3, temasTotal: 16 }, AHORA).progreso).toBe('Practicaste 12 de 16 temas · 3 en Bien')
  })
  it('con menos del 25 % en Bien, solo dice lo practicado', () => {
    expect(tarjetaDeMateria({ ...base, bien: 2, temasTotal: 16 }, AHORA).progreso).toBe('Practicaste 12 de 16 temas')
  })
  it('sin resultados: nada de hoy ni de progreso, «Todavía no practicaste»', () => {
    expect(tarjetaDeMateria({ ...base, hayResultados: false, ultimaPractica: null, practicados: 0 }, AHORA)).toEqual({
      lineaDeHoy: null,
      puedePracticarHoy: false,
      ultima: 'Todavía no practicaste',
      progreso: null,
    })
  })
  it('día de simulacro: la línea lo dice y no hay «Practicar hoy»', () => {
    const t = tarjetaDeMateria({ ...base, hoy: { temas: ['A'], simulacro: true, corto: true } }, AHORA)
    expect(t.lineaDeHoy).toBe('Hoy: simulacro')
    expect(t.puedePracticarHoy).toBe(false)
  })
  it('sin plan (sin fecha o examen pasado): sin línea de hoy', () => {
    const t = tarjetaDeMateria({ ...base, hoy: null }, AHORA)
    expect(t.lineaDeHoy).toBeNull()
    expect(t.puedePracticarHoy).toBe(false)
  })
  it('una lista de datos vieja (sin los campos nuevos) no rompe', () => {
    const t = tarjetaDeMateria({ temasTotal: 16, bien: 3, hayResultados: true }, AHORA)
    expect(t.progreso).toBe('Practicaste 3 de 16 temas · 3 en Bien')
    expect(t.lineaDeHoy).toBeNull()
    expect(t.ultima).toBe('Todavía no practicaste')
  })
})

describe('CD3 · lineaDeHoy y diasDesde', () => {
  it('más de dos temas: los dos primeros y «y N más»', () => {
    expect(lineaDeHoy({ temas: ['A', 'B', 'C', 'D'], simulacro: false })).toBe('Hoy: A · B y 2 más')
    expect(lineaDeHoy({ temas: ['A', 'B', 'C'], simulacro: false })).toBe('Hoy: A · B y 1 más')
  })
  it('hoy, ayer y hace N días', () => {
    const dice = (n: number) => tarjetaDeMateria({ ...base, ultimaPractica: haceDias(n) }, AHORA).ultima
    expect(dice(0)).toBe('Última práctica: hoy')
    expect(dice(1)).toBe('Última práctica: ayer')
    expect(dice(10)).toBe('Última práctica: hace 10 días')
    expect(dice(14)).toBe('Última práctica: hace 2 semanas')
    expect(dice(21)).toBe('Última práctica: hace 3 semanas')
    expect(dice(59)).toBe('Última práctica: hace 8 semanas')
    expect(dice(60)).toBe('Última práctica: hace 2 meses')
    expect(dice(95)).toBe('Última práctica: hace 3 meses')
  })
  it('una fecha inválida o futura no da días negativos', () => {
    expect(diasDesde('basura', AHORA)).toBe(0)
    expect(diasDesde(new Date(AHORA.getTime() + 5 * 86_400_000).toISOString(), AHORA)).toBe(0)
  })
})
