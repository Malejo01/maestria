/** L69-6 · El banco no trae las 3.000 preguntas de una: lee las más nuevas, la materia pedida o justo las claves pedidas. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, leerGuardadas, materiasConGuardadas } = vi.hoisted(() => ({ sqlMock: vi.fn(), leerGuardadas: vi.fn(), materiasConGuardadas: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/banco-guardadas-server', () => ({ leerGuardadas, materiasConGuardadas }))

import { leerDeLaUrl } from './banco'
import { leerBanco } from './banco-server'

const fila = (quiz: number, indice: number) => ({
  quiz_id: quiz, indice, title: 'Tarea', teacher_program_id: 4, subject_name: 'Matemática', created_at: '2026-12-01T10:00:00Z',
  pregunta: { type: 'true_false', question: `Pregunta ${quiz}-${indice}`, correctAnswer: true }, valor: null,
})
const textos = () => sqlMock.mock.calls.map((c) => (c[0] as TemplateStringsArray).join('?'))
const deLasPreguntas = () => textos().findIndex((t) => t.includes('jsonb_array_elements'))
const valores = (n: number) => sqlMock.mock.calls[n].slice(1)

/** Responde según la consulta, no según el orden. */
function base(preguntas: unknown[], materias: unknown[] = []) {
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const t = partes.join('?')
    if (t.includes('jsonb_array_elements')) return preguntas
    if (t.includes('FROM teacher_programs\n') || t.includes('subject_name, nivel'))
      return [{ id: 4, subject_name: 'Matemática', units: [] }, { id: 9, subject_name: 'Historia', units: [] }]
    if (t.includes('DISTINCT')) return materias
    return []
  })
}

beforeEach(() => {
  sqlMock.mockReset()
  leerGuardadas.mockReset()
  leerGuardadas.mockResolvedValue([])
  materiasConGuardadas.mockReset()
  materiasConGuardadas.mockResolvedValue([])
})

describe('leerBanco · tope de lectura', () => {
  it('pide a la base 300 preguntas y una más, y avisa que hay más', async () => {
    base(Array.from({ length: 301 }, (_, i) => fila(1000 - i, 0)))
    const r = await leerBanco('docente-1')
    expect(valores(deLasPreguntas())).toContain(301)
    expect(r.hayMas).toBe(true)
    expect(r.total).toBe(300)
  })

  it('si entran todas, no hay más', async () => {
    base([fila(1, 0)])
    expect((await leerBanco('docente-1')).hayMas).toBe(false)
  })

  it('«Ver más» sube el tope', async () => {
    base([])
    await leerBanco('docente-1', {}, 600, 600)
    expect(valores(deLasPreguntas())).toContain(601)
  })

  it('con una materia, la base filtra por ella; el selector sigue mostrando las demás', async () => {
    base([fila(1, 0)], [{ id: 4 }, { id: 9 }])
    const r = await leerBanco('docente-1', { materiaId: 4 })
    expect(textos()[deLasPreguntas()]).toMatch(/q\.teacher_program_id = \?/)
    expect(valores(deLasPreguntas())).toContain(4)
    expect(r.facetas.materias.map((m) => m.id).sort()).toEqual([4, 9])
  })
})

describe('leerBanco · claves (Armar)', () => {
  it('pide justo esas preguntas, sin reportes ni guardadas si no se pidieron', async () => {
    base([fila(12, 3)])
    const r = await leerBanco('docente-1', { claves: ['12:3', '15:0'] })
    expect(textos()[deLasPreguntas()]).toContain('unnest')
    expect(valores(deLasPreguntas())).toContainEqual([12, 15])
    expect(valores(deLasPreguntas())).toContainEqual([3, 0])
    expect(textos().join()).not.toContain('feedback_reports')
    expect(leerGuardadas).not.toHaveBeenCalled()
    expect(r.preguntas.map((p) => p.clave)).toEqual(['12:3'])
    expect(r.hayMas).toBe(false)
  })

  it('solo guardadas: no lee ninguna tarea', async () => {
    base([])
    await leerBanco('docente-1', { claves: ['g:7'] })
    expect(deLasPreguntas()).toBe(-1)
    expect(leerGuardadas).toHaveBeenCalledWith('docente-1', { ids: [7] })
  })
})

const guardada = (id: number) => ({
  quizId: 0, indice: 0, titulo: '', materiaId: null, materia: '', creadoEl: '2026-12-01T10:00:00Z', valor: null, guardadaId: id,
  pregunta: { type: 'true_false', question: `Guardada ${id}`, correctAnswer: true },
})

describe('leerBanco · tope de las guardadas', () => {
  it('pide las 300 más nuevas y una más, y avisa que hay más', async () => {
    base([])
    leerGuardadas.mockResolvedValue(Array.from({ length: 301 }, (_, i) => guardada(i + 1)))
    const r = await leerBanco('docente-1')
    expect(leerGuardadas).toHaveBeenCalledWith('docente-1', { cuantas: 301, materiaId: null })
    expect(r.hayMas).toBe(true)
    expect(r.total).toBe(300)
  })

  it('con una materia se la pide a la base, y el selector muestra las materias que solo tienen guardadas', async () => {
    base([], [])
    materiasConGuardadas.mockResolvedValue([9])
    const r = await leerBanco('docente-1', { materiaId: 4 }, 600, 600)
    expect(leerGuardadas).toHaveBeenCalledWith('docente-1', { cuantas: 601, materiaId: 4 })
    expect(r.facetas.materias.map((m) => m.id)).toEqual([9])
  })
})

describe('leerDeLaUrl', () => {
  it('sin número o con uno chico, el de arranque; nunca más que el máximo', () => {
    expect([null, 'x', '1', '900', '99999'].map(leerDeLaUrl)).toEqual([300, 300, 300, 900, 3000])
  })
})
