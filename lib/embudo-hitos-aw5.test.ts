import { describe, expect, it } from 'vitest'
import { CAMPANA_MAX, primeraSemanaDeLaLista, semanaCorta } from './embudo-hitos'
import { COOKIES, EMBUDO_HITOS, PRIVACIDAD_META } from './textos'

describe('AW5 · fechas de la lista de gasto', () => {
  it('«lun 7/12» sin ceros', () => {
    expect(semanaCorta('2026-12-07')).toBe('lun 7/12')
    expect(semanaCorta('2026-01-05')).toBe('lun 5/1')
    expect(semanaCorta('nada')).toBe('')
  })
  it('la lista cubre 12 semanas contando la actual', () => {
    expect(primeraSemanaDeLaLista('2026-12-07')).toBe('2026-09-21')
  })
  it('el tope de la campaña es 60', () => expect(CAMPANA_MAX).toBe(60))
})

describe('AW5 · textos', () => {
  it('el aviso de cookies dice todo lo que se acepta', () => {
    expect(COOKIES.texto).toContain('cookie de Meta')
    expect(COOKIES.texto).toContain('cuando te registrás o pagás')
    expect(COOKIES.texto).toContain('Nunca enviamos datos de alumnos')
  })
  it('la privacidad de Meta habla en segunda persona y es un apéndice', () => {
    expect(PRIVACIDAD_META.titulo).toBe('Apéndice: Meta')
    const todo = PRIVACIDAD_META.parrafos.join(' ')
    expect(todo).toContain('Cuando te registrás como docente, activás tu prueba o pagás, le enviamos')
    expect(todo).not.toMatch(/Cuando un docente|su email|el email en claro/)
  })
  it('los encabezados de hitos y el mensaje de guardado', () => {
    expect(EMBUDO_HITOS.hitos.primera_materia).toBe('1.ª materia')
    expect(EMBUDO_HITOS.hitos.primer_alumno).toBe('1.er alumno')
    expect(EMBUDO_HITOS.hitos.primer_pago).toBe('1.er pago')
    expect(EMBUDO_HITOS.gasto.guardado('$ 15.000', 'Meta', 'lun 7/12', '')).toBe('Listo: $ 15.000 en Meta, semana del lun 7/12.')
  })
})
