import { describe, expect, it } from 'vitest'
import { filtroVigente } from './filtro-de-cuestionarios'

describe('filtroVigente', () => {
  it('una materia que ya no está vuelve a «all»', () => {
    expect(filtroVigente('teacher-7', [1, 2])).toBe('all')
  })
  it('una materia vigente no se pisa', () => {
    expect(filtroVigente('teacher-2', [1, 2])).toBe('teacher-2')
  })
  it('«all» y otros filtros quedan como están', () => {
    expect(filtroVigente('all', [])).toBe('all')
    expect(filtroVigente('math', [])).toBe('math')
  })
})
