import { describe, expect, it } from 'vitest'
import { MI_PROGRESO, PROGRESO_POR_TEMA } from '@/lib/textos'

/**
 * LS15 · «Flojo» (antes «A reforzar», E9) es el estado de un tema en «Por tema» (acierto bajo, lib/alumnos-docente.ts). La pestaña de
 * /history lista otra cosa (los errores que la IA detectó y siguen sin superarse, tabla student_misconceptions):
 * con el mismo nombre, la pestaña decía «(1)» y «Por tema» mostraba 3.
 */
describe('LS15 · un nombre, una regla', () => {
  it('la pestaña y la tarjeta de resumen no se llaman como el estado de «Por tema»', () => {
    const estado = PROGRESO_POR_TEMA.estados.a_reforzar
    for (const texto of [MI_PROGRESO.pestanas.reforzar(0), MI_PROGRESO.pestanas.reforzar(3), MI_PROGRESO.resumen.aReforzar]) {
      expect(texto).not.toContain(estado)
    }
  })
  it('la pestaña conserva el número', () => {
    expect(MI_PROGRESO.pestanas.reforzar(1)).toBe('Errores que se repiten (1)')
  })
})
