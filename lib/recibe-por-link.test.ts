import { describe, expect, it } from 'vitest'
import { cursoTieneLugar } from './planes'
import { cursoQueRecibe, otrosCursosConAlumnos, recibePorLink } from './recibe-por-link'

const gratis = { estado: 'gratis' as const, tipo: 'particular' as const, modalidad: 'curso' as const, enEsteCurso: 0, otrosCursosConAlumnos: 1 }

describe('recibePorLink (EQB28.2)', () => {
  it('en el gratis, por debajo del tope, dice lo mismo que cursoTieneLugar', () => {
    for (const enEsteCurso of [0, 1, 34]) {
      for (const otros of [0, 1, 2]) {
        const p = { ...gratis, enEsteCurso, otrosCursosConAlumnos: otros }
        expect(recibePorLink(p)).toBe(cursoTieneLugar(p))
      }
    }
  })

  it('sin dato de modalidad, como curso', () => {
    expect(recibePorLink({ ...gratis, modalidad: null })).toBe(false)
  })

  it('curso lleno, planes pagos, exento, vencido y particular quedan como antes', () => {
    expect(recibePorLink({ ...gratis, enEsteCurso: 35 })).toBe(true)
    expect(recibePorLink({ ...gratis, estado: 'activo' })).toBe(true)
    expect(recibePorLink({ ...gratis, estado: 'exento' })).toBe(true)
    expect(recibePorLink({ ...gratis, estado: 'vencido' })).toBe(true)
    expect(recibePorLink({ ...gratis, modalidad: 'particular' })).toBe(true)
  })

  it('cuenta los otros cursos con alumnos, sin éste', () => {
    const porCodigo = new Map([[1, 3], [2, 0], [3, 1]])
    expect(otrosCursosConAlumnos(porCodigo, 1)).toBe(1)
    expect(otrosCursosConAlumnos(porCodigo, 2)).toBe(2)
  })

  it('nombra el curso abierto que recibe', () => {
    expect(cursoQueRecibe([{ name: '3.º A' }, { name: '3.º B', recibePorLink: false }, { name: 'Viejo', status: 'closed' }])).toBe('3.º A')
  })
})
