import { describe, expect, it } from 'vitest'
import { ACCION_DE_LAS_PRACTICAS, etiquetaDeCaracter, etiquetaDeComplejidad, queSonLasPracticas, renglonDeArea } from './area-interfaz'
import { AREA_IDS, PERFILES } from './areas'
import { AREA_DE_LA_MATERIA } from './textos'

describe('LS12 · textos del renglón y complejidad legible', () => {
  it('fija los textos del botón y del menú', () => {
    expect(AREA_DE_LA_MATERIA.modoMixto).toBe('Las dos cosas en la misma tarea.')
    expect(AREA_DE_LA_MATERIA.cambiar).toBe('Cambiar de materia')
    expect(AREA_DE_LA_MATERIA.cambiarArea).toBe('Cambiar de materia (elegí el tipo)')
    expect(AREA_DE_LA_MATERIA.elegirArea).toBe('¿De qué tipo es esta materia?')
  })

  it('la complejidad se muestra legible', () => {
    expect(etiquetaDeComplejidad('basico')).toBe('Básica')
    expect(etiquetaDeComplejidad('Intermedio')).toBe('Intermedia')
    expect(etiquetaDeComplejidad('intermedia')).toBe('Intermedia')
    expect(etiquetaDeComplejidad('avanzado')).toBe('Avanzada')
    expect(etiquetaDeComplejidad('alta')).toBe('Avanzada')
    expect(etiquetaDeComplejidad('otra cosa')).toBe('otra cosa')
    expect(etiquetaDeComplejidad('')).toBe('')
  })
})

describe('el renglón del área', () => {
  it('Antropología: análisis de casos', () => {
    expect(renglonDeArea('sociales', 0.9)).toBe(
      'Es una materia de Ciencias sociales y humanidades: las preguntas de práctica van a plantear casos para analizar.',
    )
  })

  it('con confianza baja: "Nos parece que es…"', () => {
    expect(renglonDeArea('administracion', 0.45)).toMatch(/^Nos parece que es una materia de Administración, marketing y gestión: las preguntas de práctica van a /)
  })

  it('lo que eligió el docente nunca dice "Nos parece"', () => {
    expect(renglonDeArea('artes', 0.2, 'manual')).toMatch(/^Es una materia de Artes, diseño y comunicación visual: /)
  })

  it('matemática sigue diciendo ejercicios', () => {
    expect(queSonLasPracticas('matematica')).toBe('problemas para resolver')
  })

  it('el chip de cada unidad', () => {
    expect(['cuantitativo', 'conceptual', 'mixto'].map((c) => etiquetaDeCaracter(c as never))).toEqual(['Con cálculos', 'Conceptual', 'Mixta'])
  })
})

describe('el renglón sin jerga (LS6)', () => {
  it('Lengua: leer un texto y usar la lengua', () => {
    expect(renglonDeArea('lengua', 0.9)).toBe(
      'Es una materia de Lengua, literatura e idiomas: las preguntas de práctica van a pedir leer un texto y usar la lengua.',
    )
  })

  it('«Otra» no dice «materia de Otra»', () => {
    expect(renglonDeArea('otra', 0.9)).toMatch(/^Es una materia de otro tipo: /)
  })

  it('cada área se lee bien después de «van a», sin «área», «práctica(s)» pegada ni «ejercicios»', () => {
    for (const id of AREA_IDS) {
      const r = renglonDeArea(id, 0.9)
      expect(r, id).toMatch(/van a (ser|pedir|plantear) /)
      expect(r, id).not.toMatch(/[Áá]rea|Ejercicios|·/)
      expect(ACCION_DE_LAS_PRACTICAS[id].trim().length, id).toBeGreaterThan(8)
    }
  })

  it('la etiqueta que va al prompt y al selector no se tocó', () => {
    expect(PERFILES.lengua.modos.practico.etiqueta).toBe('Ejercicios: textos y uso')
  })
})

describe('las tarjetas de modo según el área (A4)', () => {
  it('Antropología: "Ejercicios: análisis de casos", no ejercicios', async () => {
    const { tarjetaDeModo } = await import('./area-interfaz')
    expect(tarjetaDeModo('sociales', 'practico')).toEqual({ titulo: 'Ejercicios: análisis de casos', detalle: 'Aplicar lo aprendido: análisis de casos.' })
    expect(tarjetaDeModo('matematica', 'practico').titulo).toBe('Ejercicios: problemas para resolver')
  })
})
