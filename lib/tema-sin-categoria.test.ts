import { describe, expect, it } from 'vitest'
import { armarAvisosDelAlumno } from './avisos-alumno'
import { CATEGORIA_POR_DEFECTO } from './importar-moodle-constantes'
import { nombreDeTemaParaAlumno, temaCortoParaAlumno } from './tema-corto'

/** EQD2.5 · La categoría con la que Moodle guarda lo que vino sin categoría no es un tema: el alumno lee «Sin tema». */
describe('EQD2.5 · «Importadas» no es un tema para el alumno', () => {
  it('se muestra como «Sin tema»; los demás, como siempre', () => {
    expect(nombreDeTemaParaAlumno(CATEGORIA_POR_DEFECTO)).toBe('Sin tema')
    expect(temaCortoParaAlumno(CATEGORIA_POR_DEFECTO)).toBe('Sin tema')
    expect(nombreDeTemaParaAlumno('Importadas de Francia')).toBe('Importadas de Francia')
    expect(nombreDeTemaParaAlumno('Fracciones')).toBe('Fracciones')
  })

  it('también en el aviso de tema superado', () => {
    const [aviso] = armarAvisosDelAlumno(
      [{ tipo: 'temaSuperado', misconceptionId: 1, tema: CATEGORIA_POR_DEFECTO, porDocente: false, superadoEl: '2026-12-20T00:00:00.000Z' }],
      { vistoEl: null, puedeMarcar: false },
      new Date('2026-12-27T12:00:00Z'),
    )
    expect(aviso.detalle).toContain('Sin tema')
    expect(aviso.detalle).not.toContain(CATEGORIA_POR_DEFECTO)
  })
})
