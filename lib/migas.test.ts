import { describe, expect, it } from 'vitest'
import { grupoDeOrigen, migasDeLaFicha } from './migas'

describe('grupoDeOrigen', () => {
  it('acepta sólo /teacher/grupos/<id>', () => {
    expect(grupoDeOrigen('/teacher/grupos/4')).toBe(4)
    expect(grupoDeOrigen('/teacher/grupos/4?pestaña=tareas')).toBe(4)
    for (const malo of [null, undefined, '', '/teacher', '/teacher/grupos/x', 'https://otro.com/teacher/grupos/4', '//evil.com', '/teacher/grupos/4/imprimir']) {
      expect(grupoDeOrigen(malo)).toBeNull()
    }
  })
})

describe('migasDeLaFicha', () => {
  it('sin origen: Alumnos > Nombre', () => {
    expect(migasDeLaFicha({ nombre: 'Ana Pérez' })).toEqual([
      { etiqueta: 'Alumnos', href: '/teacher?seccion=alumnos&vista=alumnos' },
      { etiqueta: 'Ana Pérez', href: null },
    ])
  })

  it('desde un grupo: Cursos > Grupo > Nombre, con el nombre del grupo si vino', () => {
    expect(migasDeLaFicha({ nombre: 'Ana', volver: '/teacher/grupos/4', grupo: '3° A' })).toEqual([
      { etiqueta: 'Cursos', href: '/teacher?seccion=alumnos&vista=grupos' },
      { etiqueta: '3° A', href: '/teacher/grupos/4' },
      { etiqueta: 'Ana', href: null },
    ])
    expect(migasDeLaFicha({ nombre: 'Ana', volver: '/teacher/grupos/4' })[1].etiqueta).toBe('Grupo')
  })

  it('un origen que no es un grupo propio se ignora', () => {
    expect(migasDeLaFicha({ nombre: 'Ana', volver: 'https://x.com' })[0].etiqueta).toBe('Alumnos')
  })
})

describe('LS170 · la miga se llama como la barra', () => {
  it('con modalidad curso la primera miga es «Cursos» y vuelve a la lista de cursos', () => {
    const migas = migasDeLaFicha({ nombre: 'Ana', modalidad: 'curso' })
    expect(migas[0]).toEqual({ etiqueta: 'Cursos', href: '/teacher?seccion=alumnos&vista=grupos' })
  })
  it('particular o sin dato: «Alumnos»', () => {
    expect(migasDeLaFicha({ nombre: 'Ana', modalidad: 'particular' })[0].etiqueta).toBe('Alumnos')
    expect(migasDeLaFicha({ nombre: 'Ana' })[0].etiqueta).toBe('Alumnos')
  })
  it('con perfil «ambos», la ficha sin grupo de origen cuelga de «Alumnos»', () => {
    expect(migasDeLaFicha({ nombre: 'Ana', modalidad: 'curso', inicio: 'ambos' })[0].etiqueta).toBe('Alumnos')
  })
  it('la miga del grupo usa el mismo nombre que la barra', () => {
    expect(migasDeLaFicha({ nombre: 'Ana', volver: '/teacher/grupos/4', modalidad: 'curso' })[0].etiqueta).toBe('Cursos')
  })
})
