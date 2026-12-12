import { describe, expect, it } from 'vitest'
import { tituloConNombre, tituloDelGrupo, tituloDelPanel } from './titulos'
import { TITULOS } from './textos'

describe('BD11 · títulos', () => {
  it('con nombre: el nombre; vacío o ausente: el genérico', () => {
    expect(tituloConNombre('  Sofía   Ramírez ', 'Alumno')).toBe('Sofía Ramírez')
    expect(tituloConNombre('', 'Alumno')).toBe('Alumno')
    expect(tituloConNombre(null, 'Grupo')).toBe('Grupo')
  })
  it('el panel: una sección, un título', () => {
    expect(tituloDelPanel(undefined)).toBe('Hoy')
    expect(tituloDelPanel('alumnos', 'alumnos')).toBe('Mis alumnos')
    expect(tituloDelPanel('alumnos', 'grupos')).toBe('Mis cursos')
    expect(tituloDelPanel('tareas')).toBe('Mis tareas')
    expect(tituloDelPanel('rara')).toBe('Hoy')
  })
  it('los títulos no repiten la marca (la agrega el template)', () => {
    // LS403c: algunos títulos se arman con un dato (`probarNivel(nivel)`); se prueban con un valor de muestra.
    for (const t of Object.values(TITULOS)) expect(typeof t === 'function' ? (t as (x: string) => string)('Primario') : t).not.toMatch(/MaestrIA$/)
  })
})

describe('BD15 · título del grupo', () => {
  it('el grupo y la pestaña', () => {
    expect(tituloDelGrupo('Lengua', 'tareas')).toBe('Lengua · Tareas')
    expect(tituloDelGrupo(' Lengua ', 'alumnos')).toBe('Lengua · Alumnos')
    expect(tituloDelGrupo(null, 'temas')).toBe('Grupo · Temas')
  })
})
