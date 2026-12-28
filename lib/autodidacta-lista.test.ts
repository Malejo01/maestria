import { describe, expect, it } from 'vitest'
import { diasDesde, lineaDeHoy, tarjetaDeMateria, textoDeManana } from './autodidacta-lista'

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
  it('CK7a · sin pase, el día de simulacro dice «Hoy: repasá lo flojo»; con pase, «Hoy: simulacro»', () => {
    const hoy = { temas: ['A'], simulacro: true, corto: true }
    expect(tarjetaDeMateria({ ...base, hoy, sinPase: true }, AHORA).lineaDeHoy).toBe('Hoy: repasá lo que tenés que reforzar')
    expect(tarjetaDeMateria({ ...base, hoy, sinPase: false }, AHORA).lineaDeHoy).toBe('Hoy: simulacro')
  })
  it('L25-c (C437) · día de simulacro sin pase: también «Practicar hoy»; con pase o sin el dato, no', () => {
    const hoy = { temas: ['A'], simulacro: true, corto: true }
    expect(tarjetaDeMateria({ ...base, hoy, sinPase: true }, AHORA).puedePracticarHoy).toBe(true)
    expect(tarjetaDeMateria({ ...base, hoy, sinPase: false }, AHORA).puedePracticarHoy).toBe(false)
    expect(tarjetaDeMateria({ ...base, hoy }, AHORA).puedePracticarHoy).toBe(false)
  })
  it('L25-c (C437) · sin pase pero sin temas, con lo de hoy hecho o sin resultados: sin «Practicar hoy»', () => {
    const hoy = { temas: ['A'], simulacro: true, corto: true }
    expect(tarjetaDeMateria({ ...base, hoy: { ...hoy, temas: [] }, sinPase: true }, AHORA).puedePracticarHoy).toBe(false)
    expect(tarjetaDeMateria({ ...base, hoy, sinPase: true, practicoHoy: true }, AHORA).puedePracticarHoy).toBe(false)
    expect(tarjetaDeMateria({ ...base, hoy, sinPase: true, hayResultados: false }, AHORA).puedePracticarHoy).toBe(false)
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

describe('CI2 · la tarjeta con la práctica de hoy hecha', () => {
  const listo = { ...base, practicoHoy: true, manana: { tipo: 'temas' as const, temas: ['Integrales'] } }
  it('«Hoy: listo · Mañana: X» y sin «Practicar hoy»', () => {
    expect(tarjetaDeMateria(listo, AHORA)).toMatchObject({ lineaDeHoy: 'Hoy: listo · Mañana: Integrales', puedePracticarHoy: false })
  })
  it('mañana simulacro, mañana el examen y sin dato de mañana', () => {
    expect(tarjetaDeMateria({ ...listo, manana: { tipo: 'simulacro' } }, AHORA).lineaDeHoy).toBe('Hoy: listo · Mañana: simulacro')
    expect(tarjetaDeMateria({ ...listo, manana: { tipo: 'simulacro' }, sinPase: true }, AHORA).lineaDeHoy).toBe('Hoy: listo · Mañana: repasá lo que tenés que reforzar')
    expect(tarjetaDeMateria({ ...listo, sinPase: true }, AHORA).lineaDeHoy).toBe('Hoy: listo · Mañana: Integrales')
    expect(tarjetaDeMateria({ ...listo, manana: { tipo: 'examen' } }, AHORA).lineaDeHoy).toBe('Hoy: listo · Mañana es el examen')
    expect(tarjetaDeMateria({ ...listo, manana: null }, AHORA).lineaDeHoy).toBe('Hoy: listo')
  })
  it('sin practicoHoy (o en falso), todo como antes', () => {
    expect(tarjetaDeMateria({ ...base, manana: { tipo: 'temas', temas: ['X'] } }, AHORA)).toEqual(tarjetaDeMateria(base, AHORA))
    expect(tarjetaDeMateria({ ...base, practicoHoy: false }, AHORA).puedePracticarHoy).toBe(true)
  })
  it('los temas de mañana se recortan con «y N más» en la tarjeta, no en la materia', () => {
    const m = { tipo: 'temas' as const, temas: ['A', 'B', 'C'] }
    expect(textoDeManana(m, 2)).toBe('Mañana: A · B y 1 más')
    expect(textoDeManana(m)).toBe('Mañana: A · B · C')
  })
})

describe('L30-a · C457 · sin cupo, la lista no ofrece «Practicar hoy»', () => {
  const sinCupo = { ...base, sinCupo: true }
  it('sin «Practicar hoy» y la línea dice por qué', () => {
    expect(tarjetaDeMateria(sinCupo, AHORA)).toMatchObject({ lineaDeHoy: 'Ya usaste las prácticas gratis.', puedePracticarHoy: false, sinCupo: true })
  })
  it('también en el día de simulacro sin pase (C437)', () => {
    const t = tarjetaDeMateria({ ...sinCupo, hoy: { temas: ['A'], simulacro: true, corto: true }, sinPase: true }, AHORA)
    expect(t).toMatchObject({ lineaDeHoy: 'Ya usaste las prácticas gratis.', puedePracticarHoy: false })
  })
  it('con lo de hoy hecho no promete la de mañana: «Hoy: listo» y el motivo', () => {
    const listo = { ...sinCupo, practicoHoy: true }
    const linea = 'Hoy: listo · Ya usaste las prácticas gratis.'
    expect(tarjetaDeMateria({ ...listo, manana: { tipo: 'temas', temas: ['X'] } }, AHORA)).toMatchObject({ lineaDeHoy: linea, puedePracticarHoy: false })
    expect(tarjetaDeMateria({ ...listo, manana: { tipo: 'simulacro' }, sinPase: true }, AHORA).lineaDeHoy).toBe(linea)
    expect(tarjetaDeMateria({ ...listo, manana: null }, AHORA).lineaDeHoy).toBe(linea)
    expect(tarjetaDeMateria({ ...listo, manana: { tipo: 'examen' } }, AHORA).lineaDeHoy).toBe('Hoy: listo · Mañana es el examen · Ya usaste las prácticas gratis.')
  })
  it('con el cupo mensual del básico, «de este mes»', () => {
    expect(tarjetaDeMateria({ ...sinCupo, cupoDelMes: true }, AHORA).lineaDeHoy).toBe('Ya usaste las prácticas de este mes.')
    expect(tarjetaDeMateria({ ...sinCupo, cupoDelMes: true, practicoHoy: true }, AHORA).lineaDeHoy).toBe('Hoy: listo · Ya usaste las prácticas de este mes.')
  })
  it('sin plan o sin resultados no cambia la línea', () => {
    expect(tarjetaDeMateria({ ...sinCupo, hoy: null }, AHORA).lineaDeHoy).toBeNull()
    expect(tarjetaDeMateria({ ...sinCupo, hayResultados: false }, AHORA).lineaDeHoy).toBeNull()
  })
})

describe('L30-a · C462 · el día del examen, en la lista', () => {
  // AHORA es el 20/12 al mediodía en Argentina.
  it('con 0 días: «Mucha suerte.» (el encabezado ya dice que es hoy), con y sin resultados', () => {
    const t = tarjetaDeMateria({ ...base, hoy: null, fechaExamen: '2026-12-20' }, AHORA)
    expect(t).toMatchObject({ lineaDeHoy: 'Mucha suerte.', puedePracticarHoy: false })
    expect(tarjetaDeMateria({ ...base, hoy: null, hayResultados: false, fechaExamen: '2026-12-20' }, AHORA).lineaDeHoy).toBe('Mucha suerte.')
  })
  it('el día antes, el día después y sin fecha: no', () => {
    for (const fechaExamen of ['2026-12-19', '2026-12-21', null]) {
      expect(tarjetaDeMateria({ ...base, hoy: null, fechaExamen }, AHORA).lineaDeHoy).toBeNull()
    }
  })
})
