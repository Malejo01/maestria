import { describe, expect, it } from 'vitest'
import { aPrograma } from '@/lib/programa-desde-api'

describe('aPrograma (AE3)', () => {
  it('lee la fila en snake_case tal como la devuelve la API', () => {
    const p = aPrograma({
      id: 31,
      user_id: 'docente',
      subject_name: 'Física',
      icon_name: 'atom' as never,
      color_name: 'blue' as never,
      pedagogy_profile: { level: 'Secundario', degree: 'No aplica', academicYear: '3er Año', complexity: 'Intermedio', assessmentStyle: 'mixto', methodology: 'x' },
      units: [{ id: 'u1', title: 'Cinemática' }] as never,
      source_file_name: 'programa.pdf',
      created_at: '2026-11-01T00:00:00Z',
      nivel: 'Secundario',
      grado: '3er Año',
    })
    expect(p).toMatchObject({
      id: 31,
      userId: 'docente',
      subjectName: 'Física',
      iconName: 'atom',
      colorName: 'blue',
      sourceFileName: 'programa.pdf',
      createdAt: '2026-11-01T00:00:00Z',
      nivel: 'Secundario',
      grado: '3er Año',
    })
    expect(p.units).toHaveLength(1)
    expect(p.pedagogyProfile.methodology).toBe('x')
  })

  it('lee la forma camelCase y prefiere ésta sobre la snake_case', () => {
    const p = aPrograma({ id: 2, userId: 'a', user_id: 'b', subjectName: 'Lengua', subject_name: 'Otra' })
    expect(p.userId).toBe('a')
    expect(p.subjectName).toBe('Lengua')
  })

  it('units vacío si no es un array (null, undefined, texto, objeto)', () => {
    for (const units of [null, undefined, '[]', '[{"id":"u1"}]', {}, 5]) {
      expect(aPrograma({ id: 1, units: units as never }).units).toEqual([])
    }
  })

  it('un array de unidades se conserva', () => {
    expect(aPrograma({ id: 1, units: [{ id: 'u1' }, { id: 'u2' }] as never }).units).toHaveLength(2)
  })

  it('con casi nada, toma los valores por defecto y no lanza', () => {
    const p = aPrograma({ id: 9 })
    expect(p.id).toBe(9)
    expect(p.userId).toBe('')
    expect(p.subjectName).toBe('')
    expect(p.iconName).toBe('book-open')
    expect(p.colorName).toBe('teal')
    expect(p.sourceFileName).toBeNull()
    expect(p.grado).toBeNull()
    expect(p.jurisdiccion).toBeNull()
    expect(p.pedagogyProfile).toEqual({
      level: '',
      degree: '',
      academicYear: '',
      complexity: 'Intermedia',
      assessmentStyle: 'mixto',
      methodology: '',
    })
    expect(Number.isNaN(Date.parse(p.createdAt))).toBe(false)
  })

  it('el id llega como número aunque venga como texto', () => {
    expect(aPrograma({ id: '31' as never }).id).toBe(31)
  })
})
