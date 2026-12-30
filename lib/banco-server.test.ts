/**
 * LS266 · BO5 · El banco se lee siempre de la docente que pide: sus cuestionarios, sus materias y sus guardadas. Una clave
 * de otra docente (de la URL de Armar) no existe en su banco y no vuelve.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, leerGuardadas, capturar } = vi.hoisted(() => ({ sqlMock: vi.fn(), leerGuardadas: vi.fn(), capturar: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: capturar }))
vi.mock('@/lib/banco-guardadas-server', () => ({ leerGuardadas, materiasConGuardadas: async () => [] }))

import { leerBanco } from './banco-server'

const PREGUNTA = { id: 'q1', type: 'true_false', question: '¿La suma es conmutativa?', correctAnswer: true }
const consulta = (n: number) => (sqlMock.mock.calls[n][0] as TemplateStringsArray).join('?')

beforeEach(() => {
  sqlMock.mockReset()
  capturar.mockReset()
  // 3.ª lectura (CR4): sin reportes, salvo que el test diga otra cosa.
  sqlMock.mockResolvedValue([])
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
    expect(leerGuardadas).toHaveBeenCalledWith('docente-1', { cuantas: 301, materiaId: null })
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

describe('leerBanco · reportes de los alumnos (CR4)', () => {
  const REPORTE = { teacher_quiz_id: 12, question_index: 3, question_id: 'q1', veces: 2, ultimo: '2026-12-09T10:00:00Z' }

  it('la lectura va con el dueño en el JOIN, cuenta solo los abiertos (C139) y no nombra quién reportó ni el texto', async () => {
    sqlMock.mockResolvedValueOnce([REPORTE])
    await leerBanco('docente-1')
    const texto = consulta(2)
    expect(texto).toContain('feedback_reports')
    expect(texto).toMatch(/JOIN teacher_quizzes q ON q\.id = f\.teacher_quiz_id AND q\.user_id = \?/)
    // C139: los abiertos, en positivo; `revisado` es el legado de `visto` (lib/reportes.ts).
    expect(texto.replace(/\s+/g, ' ')).toContain("f.status IN ('nuevo', 'visto', 'revisado')")
    expect(texto).not.toContain('NOT IN')
    expect(texto).not.toMatch(/user_id\s*,|f\.user_id|description|is_guest/)
    expect(sqlMock.mock.calls[2].slice(1)).toEqual(['docente-1'])
  })

  it('marca la pregunta reportada y trae solo cuántas veces y cuándo', async () => {
    sqlMock.mockResolvedValueOnce([REPORTE])
    const r = await leerBanco('docente-1')
    expect(r.preguntas[0].reportada).toEqual({ veces: 2, ultimoEl: '2026-12-09T10:00:00.000Z' })
  })

  it('sin reportes (de otra docente el JOIN no los trae), no marca nada', async () => {
    sqlMock.mockResolvedValueOnce([])
    const r = await leerBanco('docente-1')
    expect(r.preguntas[0].reportada).toBeUndefined()
  })

  it('sin la tabla, el Banco sale como antes', async () => {
    sqlMock.mockRejectedValueOnce(Object.assign(new Error('no existe'), { code: '42P01' }))
    const r = await leerBanco('docente-1')
    expect(r.preguntas).toHaveLength(1)
    expect(r.preguntas[0].reportada).toBeUndefined()
  })

  it('M1 · si la lectura de reportes falla por otra cosa, el Banco sale igual, sin marcas, y el error se registra', async () => {
    sqlMock.mockRejectedValueOnce(new Error('conexión caída'))
    const r = await leerBanco('docente-1')
    expect(r.preguntas).toHaveLength(1)
    expect(r.preguntas[0].reportada).toBeUndefined()
    expect(capturar).toHaveBeenCalledTimes(1)
  })

  it('sin la tabla no se registra nada: es la válvula de siempre', async () => {
    sqlMock.mockRejectedValueOnce(Object.assign(new Error('no existe'), { code: '42P01' }))
    await leerBanco('docente-1')
    expect(capturar).not.toHaveBeenCalled()
  })
})

describe('leerBanco · la marca sobrevive a la guardada (CU2)', () => {
  it('con «solo guardadas», la guardada sin editar viene marcada', async () => {
    sqlMock.mockResolvedValueOnce([{ teacher_quiz_id: 12, question_index: 3, question_id: 'q1', veces: 2, ultimo: '2026-12-09T10:00:00Z' }])
    leerGuardadas.mockResolvedValue([{ quizId: 0, indice: 0, titulo: 'Guardada', materiaId: null, materia: '', creadoEl: '2026-12-10T10:00:00.000Z', pregunta: { ...PREGUNTA, id: 'g' }, valor: null, guardadaId: 5 }])
    const r = await leerBanco('docente-1', { soloGuardadas: true })
    expect(r.preguntas.map((p) => p.clave)).toEqual(['g:5'])
    expect(r.preguntas[0].reportada).toEqual({ veces: 2, ultimoEl: '2026-12-09T10:00:00.000Z' })
  })
  it('si leerReportadas falla, la guardada sale igual y sin marca', async () => {
    sqlMock.mockRejectedValueOnce(new Error('conexión caída'))
    leerGuardadas.mockResolvedValue([{ quizId: 0, indice: 0, titulo: 'Guardada', materiaId: null, materia: '', creadoEl: '2026-12-10T10:00:00.000Z', pregunta: PREGUNTA, valor: null, guardadaId: 5 }])
    const r = await leerBanco('docente-1', { soloGuardadas: true })
    expect(r.preguntas).toHaveLength(1)
    expect(r.preguntas[0].reportada).toBeUndefined()
  })
})
