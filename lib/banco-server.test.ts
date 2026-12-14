/**
 * LS266 · BO5 · El banco se lee siempre de la docente que pide: sus cuestionarios, sus materias y sus guardadas. Una clave
 * de otra docente (de la URL de Armar) no existe en su banco y no vuelve.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, leerGuardadas } = vi.hoisted(() => ({ sqlMock: vi.fn(), leerGuardadas: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/banco-guardadas-server', () => ({ leerGuardadas }))

import { leerBanco } from './banco-server'

const PREGUNTA = { id: 'q1', type: 'true_false', question: '¿La suma es conmutativa?', correctAnswer: true }
const consulta = (n: number) => (sqlMock.mock.calls[n][0] as TemplateStringsArray).join('?')

beforeEach(() => {
  sqlMock.mockReset()
  leerGuardadas.mockReset()
  leerGuardadas.mockResolvedValue([])
  // 1.ª lectura: preguntas de los cuestionarios; 2.ª: materias.
  sqlMock.mockResolvedValueOnce([{ quiz_id: 12, indice: 3, title: 'Tarea', teacher_program_id: 4, subject_name: 'Matemática', created_at: '2026-12-01T10:00:00Z', pregunta: PREGUNTA, valor: null }])
  sqlMock.mockResolvedValueOnce([{ id: 4, subject_name: 'Matemática', nivel: 'Secundario', grado: '1', units: [] }])
})

describe('leerBanco · de quién es lo que lee (LS266)', () => {
  it('las tres lecturas van con el id de la docente que pide', async () => {
    await leerBanco('docente-1')
    expect(consulta(0)).toContain('q.user_id =')
    expect(sqlMock.mock.calls[0].slice(1)).toContain('docente-1')
    expect(consulta(1)).toContain('user_id =')
    expect(sqlMock.mock.calls[1].slice(1)).toEqual(['docente-1'])
    expect(leerGuardadas).toHaveBeenCalledWith('docente-1')
  })

  it('las preguntas de borradores y de materias de ejemplo no entran', async () => {
    await leerBanco('docente-1')
    expect(consulta(0)).toContain("'borrador'")
    expect(consulta(0)).toContain("'ejemplo'")
  })

  it('una clave que no es de su banco (de otra docente o inventada) no devuelve nada; la suya sí', async () => {
    const ajena = await leerBanco('docente-1', { claves: ['99:0', 'g:77'] })
    expect(ajena.preguntas).toEqual([])
    expect(ajena.total).toBe(0)
    sqlMock.mockResolvedValueOnce([{ quiz_id: 12, indice: 3, title: 'Tarea', teacher_program_id: 4, subject_name: 'Matemática', created_at: '2026-12-01T10:00:00Z', pregunta: PREGUNTA, valor: null }])
    sqlMock.mockResolvedValueOnce([{ id: 4, subject_name: 'Matemática', nivel: 'Secundario', grado: '1', units: [] }])
    const propia = await leerBanco('docente-1', { claves: ['12:3'] })
    expect(propia.preguntas.map((p) => p.clave)).toEqual(['12:3'])
  })
})
