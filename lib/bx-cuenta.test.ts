import { describe, expect, it } from 'vitest'
import { ofreceBotonDeSimbolos } from '@/lib/notacion-matematica'
import { AUTODIDACTA, GRUPO, MOTOR_DEL_CUESTIONARIO, PREPARAR } from '@/lib/textos'

describe('BX4 · «Insertar símbolos matemáticos» solo en materias de matemática', () => {
  it('se ofrece en matemática, física, química, estadística…', () => {
    for (const m of ['Matemática', 'Análisis Matemático I', 'Álgebra', 'Física II', 'Química general', 'Estadística', 'Mate I', 'Análisis II', 'Mecánica', 'Termodinámica', 'Electricidad', 'Álg. Lineal', 'Probabilidad', 'Ingeniería de Software']) expect(ofreceBotonDeSimbolos(m)).toBe(true)
  })
  it('no se ofrece en Psicología, historia, didáctica', () => {
    for (const m of ['Psicología Evolutiva', 'Historia argentina', 'Didáctica General', 'Lengua']) expect(ofreceBotonDeSimbolos(m)).toBe(false)
  })
  it('sin nombre de materia (otras pantallas) se ofrece como siempre', () => {
    expect(ofreceBotonDeSimbolos(undefined)).toBe(true)
    expect(ofreceBotonDeSimbolos('  ')).toBe(true)
  })
})

describe('BX4 · textos', () => {
  it('el código del link', () => {
    expect(PREPARAR.programa.conCodigo('INST-27')).toBe('El código INST-27 se aplica cuando saques el pase.')
  })
  it('«Entrar al grupo como {nombre}»', () => {
    expect(GRUPO.entrarComo('Agus')).toBe('Entrar al grupo como Agus')
  })
  it('«Escribí tu respuesta para seguir»', () => {
    expect(MOTOR_DEL_CUESTIONARIO.escribiTuRespuesta).toBe('Escribí tu respuesta para seguir')
  })
  it('qué falta para crear la materia', () => {
    expect(AUTODIDACTA.faltaParaCrear(true, false)).toContain('subí tu programa')
    expect(AUTODIDACTA.faltaParaCrear(false, true)).toContain('fecha del examen')
    expect(AUTODIDACTA.faltaParaCrear(true, true)).toMatch(/programa.*fecha del examen/)
  })
})
