import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS334 · A dónde se le puede mandar una tarea a un alumno (o invitación): solo grupos abiertos de ESE docente; el plan Aula no manda tareas individuales. */
const m = vi.hoisted(() => ({
  filas: [] as Record<string, unknown>[],
  consultas: [] as { texto: string; valores: unknown[] }[],
  la052: true,
  bloqueo: null as unknown,
}))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    m.consultas.push({ texto: partes.join('?').replace(/\s+/g, ' '), valores })
    return m.filas
  }),
}))
vi.mock('@/lib/destinatarios-server', () => ({ tieneLa052: async () => m.la052 }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaMandar: vi.fn(async () => null), bloqueoIndividual: vi.fn(async () => m.bloqueo) }))

import { leerGruposParaMandar, leerTareasParaMandar } from './mandar-a-alumno-server'

const DOCENTE = { id: 'doc-1', email: 'doc@staging.invalid' }
const grupo = { grupo_id: '4', grupo: '3.º B', materia_id: '9', materia: 'Física' }

beforeEach(() => {
  m.filas = []
  m.consultas = []
  m.la052 = true
  m.bloqueo = null
})

describe('leerGruposParaMandar', () => {
  it('sin la 052 no hay nada que mandar: no disponible, sin consultar', async () => {
    m.la052 = false
    expect(await leerGruposParaMandar(DOCENTE, { userId: 'al-1' })).toEqual({ disponible: false, permitido: false, grupos: [] })
    expect(m.consultas).toHaveLength(0)
  })

  it('a un alumno: sus grupos abiertos con ese docente, con los números ya convertidos', async () => {
    m.filas = [grupo]
    expect(await leerGruposParaMandar(DOCENTE, { userId: 'al-1' })).toEqual({
      disponible: true,
      permitido: true,
      grupos: [{ classroomId: 4, nombre: '3.º B', materiaId: 9, materia: 'Física' }],
    })
    const q = m.consultas[0]
    expect(q.texto).toMatch(/c\.teacher_id = \?/)
    expect(q.texto).toMatch(/c\.status = 'open'/)
    expect(q.texto).toMatch(/m\.status = 'active'/)
    expect(q.valores).toEqual(['doc-1', 'al-1'])
  })

  it('a una invitación: la consulta va por la invitación, también acotada al docente y a grupos abiertos', async () => {
    m.filas = [grupo]
    await leerGruposParaMandar(DOCENTE, { invitacionId: 12 })
    const q = m.consultas[0]
    expect(q.texto).toMatch(/FROM classroom_invitations i/)
    expect(q.texto).toMatch(/c\.teacher_id = \? AND c\.status = 'open' AND i\.id = \?/)
    expect(q.valores).toEqual(['doc-1', 12])
  })

  it('el plan Aula (bloqueo individual) no permite mandar, pero lista los grupos', async () => {
    m.filas = [grupo]
    m.bloqueo = { status: 402 }
    const r = await leerGruposParaMandar(DOCENTE, { userId: 'al-1' })
    expect(r.disponible).toBe(true)
    expect(r.permitido).toBe(false)
    expect(r.grupos).toHaveLength(1)
  })

  it('sin grupos en común: lista vacía', async () => {
    expect((await leerGruposParaMandar(DOCENTE, { userId: 'al-1' })).grupos).toEqual([])
  })
})

describe('leerTareasParaMandar', () => {
  it('trae las tareas del docente pedido (solo de él) y normaliza los null', async () => {
    m.filas = [
      { id: '1', teacher_program_id: '2', title: 'Fracciones', status: 'published', question_count: '6', tipo: 'tarea', borrador: null },
      { id: 2, teacher_program_id: 2, title: 'Sin estado', status: undefined, question_count: 3, tipo: undefined, borrador: 'si' },
    ]
    const r = await leerTareasParaMandar('doc-1')
    expect(m.consultas[0].valores).toEqual(['doc-1'])
    expect(m.consultas[0].texto).toMatch(/WHERE user_id = \?/)
    expect(r).toEqual([
      { id: 1, title: 'Fracciones', teacher_program_id: 2, question_count: 6, status: 'published', tipo: 'tarea', borrador: null },
      { id: 2, title: 'Sin estado', teacher_program_id: 2, question_count: 3, status: null, tipo: null, borrador: 'si' },
    ])
  })
})
