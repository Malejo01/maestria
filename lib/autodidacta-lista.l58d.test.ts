import { describe, expect, it, vi } from 'vitest'

/** L58 (C694) · El diagnóstico no cuenta como práctica en la lista de «Me preparo solo». */
vi.mock('@/lib/db', () => ({ sql: vi.fn() }))

import { tarjetaDeMateria } from './autodidacta-lista'
import { resumirMateria } from './resumen-de-materias-server'

const AHORA = new Date('2026-12-29T15:00:00Z')
const base = { id: 1, nombre: 'Materia eqa', fechaExamen: null, unidades: [{ name: 'U1', topics: [{ name: 'a' }, { name: 'b' }, { name: 'c' }] }] } as never
const tema = (t: string, correctas = 2, total = 2) => ({ tema: t, correctas, total })
const diagnostico = { tipo: 'diagnostico', por_tema: [tema('a'), tema('b')], creado_el: '2026-12-28T12:00:00Z' }
const practica = { tipo: 'practica', por_tema: [tema('c', 0, 2)], creado_el: '2026-12-29T12:00:00Z' }
const tarjeta = (resultados: (typeof diagnostico)[]) => tarjetaDeMateria(resumirMateria(base, resultados, AHORA), AHORA)

describe('C694', () => {
  it('con solo el diagnóstico: «Hiciste el diagnóstico», sin «Practicaste» ni «Última práctica»', () => {
    const t = tarjeta([diagnostico])
    expect(t.ultima).toBe('Hiciste el diagnóstico')
    expect(t.progreso).toBeNull()
  })
  it('con una práctica cuentan solo los temas practicados', () => {
    const t = tarjeta([diagnostico, practica])
    expect(t.ultima).toBe('Última práctica: hoy')
    expect(t.progreso).toBe('Practicaste 1 de 3 temas')
  })
  it('un diagnóstico posterior no pasa a ser la última práctica', () => {
    const t = tarjeta([practica, { ...diagnostico, creado_el: '2026-12-29T14:00:00Z' }])
    expect(resumirMateria(base, [{ ...practica, creado_el: '2026-12-27T12:00:00Z' }, diagnostico], AHORA).ultimaPractica).toBe('2026-12-27T12:00:00.000Z')
    expect(t.ultima).toBe('Última práctica: hoy')
  })
  it('sin nada, como antes', () => {
    expect(tarjeta([]).ultima).toBe('Todavía no practicaste')
  })
})
