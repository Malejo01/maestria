/** ux69 · El diálogo de «Quitar»: dice qué se cierra, sin repetirse, y al final que lo propio no cambia. */
import { describe, expect, it } from 'vitest'
import { INSTITUCION } from '@/lib/textos'

const d = INSTITUCION.gestion.confirmar.detalle
const salen = 'sus alumnos salen, dejan de compartir su avance y el link deja de servir.'
const totales = 'Los cursos dejan de contar en los totales de la coordinación.'
const propios = 'Sus grupos propios, con sus alumnos, no cambian.'

describe('el texto', () => {
  it('con cursos y totales, el texto entero', () => {
    expect(d(2, true)).toBe(`Se cierran 2 cursos del instituto para siempre: ${salen} ${totales} ${propios}`)
  })

  it('singular', () => {
    expect(d(1, false)).toBe(`Se cierra 1 curso del instituto para siempre: ${salen} ${propios}`)
  })

  it('sin la cuenta (la coordinación), sin número', () => {
    expect(d(null, false)).toBe(`Sus cursos del instituto se cierran para siempre: los alumnos de esos cursos salen, dejan de compartir su avance y el link deja de servir. ${propios}`)
  })

  it('L63 (ux75-3) · con totales y cursos, dice en general cuándo dejan de verse', () => {
    const minimos = { cursos: 3, alumnos: 5 }
    const aviso = 'Si quedan menos de 3 cursos con 5 o más alumnos que comparten, los totales dejan de verse.'
    expect(d(1, true, minimos)).toBe(`Se cierra 1 curso del instituto para siempre: ${salen} ${totales} ${aviso} ${propios}`)
    expect(d(null, true, minimos)).toContain(aviso)
    expect(d(0, true, minimos)).not.toContain(aviso)
    expect(d(1, false, minimos)).not.toContain(aviso)
  })

  it('sin cursos abiertos no habla de totales', () => {
    expect(d(0, true)).toBe(`No tiene cursos abiertos en el instituto. ${propios}`)
  })
})
