import { describe, expect, it } from 'vitest'
import { ahoraDelPedido, correspondeLaBienvenida1, mailDeBienvenidaQueCorresponde, topeDeLaCorrida, type DatosDeBienvenida } from '@/lib/mails-bienvenida'

const ALTA = new Date('2026-11-10T15:00:00Z')
const enDias = (n: number, horas = 0) => new Date(ALTA.getTime() + n * 86_400_000 + horas * 3_600_000)

const base = (extra: Partial<DatosDeBienvenida> = {}): DatosDeBienvenida => ({
  altaEl: ALTA,
  ahora: enDias(2),
  cargoMateria: false,
  alumnosQuePracticaron: 0,
  esDePrueba: false,
  destinoDePrueba: false,
  ...extra,
})

describe('qué mail de bienvenida corresponde', () => {
  it('día 0 y día 1: ninguno todavía', () => {
    expect(mailDeBienvenidaQueCorresponde(base({ ahora: enDias(0, 5) }))).toBeNull()
    expect(mailDeBienvenidaQueCorresponde(base({ ahora: enDias(1, 23) }))).toBeNull()
  })

  it('día 2 sin materia: el 2', () => {
    expect(mailDeBienvenidaQueCorresponde(base({ ahora: enDias(2) }))).toBe('bienvenida_2')
  })

  it('día 2 con materia: ninguno (el 3 espera al día 5)', () => {
    expect(mailDeBienvenidaQueCorresponde(base({ cargoMateria: true }))).toBeNull()
    expect(mailDeBienvenidaQueCorresponde(base({ cargoMateria: true, ahora: enDias(4, 23) }))).toBeNull()
  })

  it('día 5 con materia y sin práctica: el 3', () => {
    expect(mailDeBienvenidaQueCorresponde(base({ cargoMateria: true, ahora: enDias(5) }))).toBe('bienvenida_3')
  })

  it('día 5 con materia y con práctica: se cortó, ninguno', () => {
    expect(mailDeBienvenidaQueCorresponde(base({ cargoMateria: true, alumnosQuePracticaron: 1, ahora: enDias(5) }))).toBeNull()
  })

  it('día 5 sin materia: sigue siendo el 2 (todavía no hizo lo que pide)', () => {
    expect(mailDeBienvenidaQueCorresponde(base({ ahora: enDias(5) }))).toBe('bienvenida_2')
  })

  it('día 14 todavía; día 15 ya no (no se le escribe a la base vieja)', () => {
    expect(mailDeBienvenidaQueCorresponde(base({ ahora: enDias(14, 23) }))).toBe('bienvenida_2')
    expect(mailDeBienvenidaQueCorresponde(base({ ahora: enDias(15) }))).toBeNull()
    expect(mailDeBienvenidaQueCorresponde(base({ cargoMateria: true, ahora: enDias(40) }))).toBeNull()
  })

  it('las cuentas de prueba no reciben, salvo con destino de prueba', () => {
    expect(mailDeBienvenidaQueCorresponde(base({ esDePrueba: true }))).toBeNull()
    expect(mailDeBienvenidaQueCorresponde(base({ esDePrueba: true, destinoDePrueba: true }))).toBe('bienvenida_2')
  })

  it('una fecha de alta inválida no manda nada', () => {
    expect(mailDeBienvenidaQueCorresponde(base({ altaEl: 'no es una fecha' }))).toBeNull()
  })
})

describe('tope y reloj de la corrida', () => {
  it('el tope por defecto es 200 y una variable inválida se ignora', () => {
    expect(topeDeLaCorrida(undefined)).toBe(200)
    expect(topeDeLaCorrida('abc')).toBe(200)
    expect(topeDeLaCorrida('-3')).toBe(200)
    expect(topeDeLaCorrida('25')).toBe(25)
  })

  it('?ahora se ignora en producción real y se acepta fuera de ella', () => {
    const real = new Date('2026-11-30T13:00:00Z')
    expect(ahoraDelPedido('2026-12-05T13:00:00Z', true, real)).toBe(real)
    expect(ahoraDelPedido('2026-12-05T13:00:00Z', false, real).toISOString()).toBe('2026-12-05T13:00:00.000Z')
    expect(ahoraDelPedido('basura', false, real)).toBe(real)
    expect(ahoraDelPedido(null, false, real)).toBe(real)
  })
})

describe('mail 1: sólo si el rol cambia a DOCENTE y el alta es reciente', () => {
  const ahora = new Date('2026-11-30T13:00:00Z')
  const hace = (dias: number) => new Date(ahora.getTime() - dias * 86_400_000)

  it('una cuenta nueva (sin rol) o un alumno que pasa a docente, recién dados de alta: sí', () => {
    expect(correspondeLaBienvenida1({ rolPrevio: null, altaEl: hace(0), ahora })).toBe(true)
    expect(correspondeLaBienvenida1({ rolPrevio: 'ALUMNO', altaEl: hace(3), ahora })).toBe(true)
  })

  it('un PATCH repetido de alguien que ya es docente: no', () => {
    expect(correspondeLaBienvenida1({ rolPrevio: 'DOCENTE', altaEl: hace(0), ahora })).toBe(false)
  })

  it('un docente viejo que pasa por el cambio de rol (alta de hace más de 14 días): no', () => {
    expect(correspondeLaBienvenida1({ rolPrevio: 'ALUMNO', altaEl: hace(14), ahora })).toBe(true)
    expect(correspondeLaBienvenida1({ rolPrevio: 'ALUMNO', altaEl: hace(15), ahora })).toBe(false)
    expect(correspondeLaBienvenida1({ rolPrevio: null, altaEl: 'basura', ahora })).toBe(false)
  })
})
