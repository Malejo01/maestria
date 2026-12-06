import { beforeEach, describe, expect, it, vi } from 'vitest'

const llamadas: { texto: string; valores: unknown[] }[] = []
let respuestas: (unknown[] | Error)[] = []
vi.mock('@/lib/db', () => ({
  sql: (partes: TemplateStringsArray, ...valores: unknown[]) => {
    llamadas.push({ texto: partes.join('?'), valores })
    const r = respuestas.shift() ?? []
    return r instanceof Error ? Promise.reject(r) : Promise.resolve(r)
  },
}))
import { examenesDelAlumno } from './informe-examenes-server'

describe('AO6 · las fechas de examen del informe', () => {
  beforeEach(() => {
    llamadas.length = 0
    respuestas = []
  })
  it('consulta sólo a ese alumno y ese docente', async () => {
    respuestas = [[{ fecha_examen: '2026-12-10', subject_name: 'Física' }]]
    expect(await examenesDelAlumno('doc', 'alu')).toEqual([{ fecha: '2026-12-10', materia: 'Física' }])
    expect(llamadas).toHaveLength(1)
    expect(llamadas[0].valores).toEqual(['doc', 'alu'])
    expect(llamadas[0].texto).toContain('m.user_id =')
  })
  it('sin fecha en el grupo, usa la de la ficha', async () => {
    respuestas = [[], [{ fecha_examen: '2026-12-12' }]]
    expect(await examenesDelAlumno('doc', 'alu')).toEqual([{ fecha: '2026-12-12', materia: null }])
  })
  it('sin las columnas, vacío', async () => {
    respuestas = [Object.assign(new Error('x'), { code: '42703' }), Object.assign(new Error('x'), { code: '42P01' })]
    expect(await examenesDelAlumno('doc', 'alu')).toEqual([])
  })
})
