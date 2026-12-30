import { describe, expect, it } from 'vitest'
import { soloImprimirOExportar } from './solo-imprimir'

/** ux79 · La regla única: en materia de un curso del instituto sin grupo abierto con miembros, la tarea se imprime o se exporta. */
const grupo = (p: object = {}) => ({ teacher_program_id: 3, status: 'open', member_count: 2, ...p })

describe('soloImprimirOExportar', () => {
  it.each([
    ['materia propia sin grupos', false, [], false],
    ['del instituto sin grupos', true, [], true],
    ['del instituto con grupo vacío', true, [grupo({ member_count: 0 })], true],
    ['del instituto con grupo cerrado', true, [grupo({ status: 'closed' })], true],
    ['del instituto con miembros en otra materia', true, [grupo({ teacher_program_id: 8 })], true],
    ['del instituto con grupo con miembros', true, [grupo()], false],
  ])('%s', (_n, delCurso, grupos, esperado) => {
    expect(soloImprimirOExportar(delCurso, grupos, 3)).toBe(esperado)
  })
})
