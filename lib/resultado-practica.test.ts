import { describe, expect, it } from 'vitest'
import { esPracticaSinNota, resumenDeAciertos } from './resultado-practica'

describe('BE2 · esPracticaSinNota', () => {
  it('la práctica que arma el alumno no tiene nota', () => {
    expect(esPracticaSinNota({})).toBe(true)
    const delGrupo: Parameters<typeof esPracticaSinNota>[0] & { classroomId?: number } = { classroomId: 4 } // «Temas de tu profe»: práctica del grupo, sin tarea (el grupo no cuenta)
    expect(esPracticaSinNota(delGrupo)).toBe(true)
  })
  it('una tarea sí tiene nota', () => {
    const tarea: Parameters<typeof esPracticaSinNota>[0] & { classroomId?: number } = { assignmentId: 12, classroomId: 4 }
    expect(esPracticaSinNota(tarea)).toBe(false)
  })
  it('la práctica extra de una tarea sigue siendo práctica (sin nota)', () => {
    expect(esPracticaSinNota({ practicaExtraId: 3, practicaDeTarea: 12 })).toBe(true)
  })
  it('BJ7: el modo autodidacta (diagnóstico, práctica y simulacro) no lleva nota', () => {
    for (const tipo of ['diagnostico', 'practica', 'simulacro'] as const) {
      expect(esPracticaSinNota({ autodidacta: { programId: 7, tipo } })).toBe(true)
    }
  })
  it('sin config, se trata como tarea: ante la duda no se esconde una nota', () => {
    expect(esPracticaSinNota(null)).toBe(false)
  })
})

describe('BE2 · resumenDeAciertos', () => {
  it('dice «7 de 10 bien», sin porcentaje ni nota', () => {
    const t = resumenDeAciertos(7, 10)
    expect(t).toBe('7 de 10 bien')
    expect(t).not.toMatch(/%|\/10/)
  })
  it('con una sola', () => {
    expect(resumenDeAciertos(1, 1)).toBe('1 de 1 bien')
  })
  it('sin nada corregido no inventa un cero', () => {
    expect(resumenDeAciertos(0, 0)).toBe('')
  })
})

describe('BV10 · esResultadoBajo', () => {
  it('menos de la mitad bien es bajo; la mitad o más, no; sin corregir, no', async () => {
    const { esResultadoBajo } = await import('./resultado-practica')
    expect(esResultadoBajo(1, 3)).toBe(true)
    expect(esResultadoBajo(0, 1)).toBe(true)
    expect(esResultadoBajo(1, 2)).toBe(false)
    expect(esResultadoBajo(3, 3)).toBe(false)
    expect(esResultadoBajo(0, 0)).toBe(false)
  })
})
