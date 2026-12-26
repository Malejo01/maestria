import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQB19.2: la ruta con la lib de verdad sobre una base simulada. */
const m = vi.hoisted(() => ({
  consultas: [] as { texto: string; valores: unknown[] }[],
  destinatarios: [] as { assignment_id: number; user_id: string | null }[],
  intentos: 0,
  reclamados: [] as { id: string; claimed_by_user_id: string }[],
}))

vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?').replace(/\s+/g, ' ').trim()
    m.consultas.push({ texto, valores })
    if (texto.includes('FROM repartos_de_practica WHERE id')) return [{ id: 41, classroom_id: 3, diagnostico_id: 12, creado_el: new Date().toISOString(), deshecho_el: null }]
    if (texto.startsWith('UPDATE repartos_de_practica')) return [{ id: 41 }]
    if (texto.includes('FROM reparto_practicas')) {
      return [{ id: 8, reparto_id: 41, unidad_id: 'u1', titulo: 'Unidad I', plan: {}, user_ids: ['ana', 'beto'], teacher_quiz_id: 50, assignment_id: 60, asignada_el: new Date().toISOString() }]
    }
    if (texto.startsWith('SELECT assignment_id, user_id FROM classroom_assignment_alumnos')) return m.destinatarios
    if (texto.startsWith('SELECT assignment_id, COUNT(*)')) return m.intentos > 0 ? [{ assignment_id: 60, total: m.intentos }] : []
    if (texto.startsWith('SELECT id, claimed_by_user_id FROM users')) return m.reclamados
    return []
  }),
}))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => ({ id: 'docente-a' })) }))
vi.mock('@/lib/destinatarios-server', () => ({ tieneLa052: vi.fn(async () => true), crearTareaParaAlumnos: vi.fn() }))
vi.mock('@/lib/diagnostico-server', () => ({ parametrosDeGeneracion: vi.fn() }))
vi.mock('@/lib/diagnostico-grupo-server', () => ({ grupoPropio: vi.fn(), leerSeguimientoDelGrupo: vi.fn() }))

import { POST } from './route'

const deshacer = () => POST(new Request('http://x', { method: 'POST' }), { params: Promise.resolve({ id: '3', repartoId: '41' }) })
const tocanLaTarea = () => m.consultas.filter((c) => /^(DELETE FROM|UPDATE) classroom_assignments /.test(c.texto))
const sacanDeLaLista = () => m.consultas.filter((c) => c.texto.startsWith('DELETE FROM classroom_assignment_alumnos'))
const delReparto = [{ assignment_id: 60, user_id: 'ana' }, { assignment_id: 60, user_id: 'beto' }]

beforeEach(() => {
  m.consultas = []
  m.destinatarios = delReparto
  m.intentos = 0
  m.reclamados = []
})

describe('deshacer un reparto con alumnos sumados a mano', () => {
  it('sin nadie sumado, la tarea se borra como antes', async () => {
    expect(await (await deshacer()).json()).toMatchObject({ retiradas: 1, compartidas: 0 })
    expect(tocanLaTarea()).toHaveLength(1)
    expect(sacanDeLaLista()).toHaveLength(0)
  })

  it.each([
    ['un alumno', 'carla'],
    ['una invitación', null],
  ])('con %s sumado aparte, la tarea queda y salen sólo los del reparto', async (_quien, userId) => {
    m.destinatarios = [...delReparto, { assignment_id: 60, user_id: userId }]
    expect(await (await deshacer()).json()).toMatchObject({ retiradas: 0, cerradas: 0, compartidas: 1 })
    expect(tocanLaTarea()).toHaveLength(0)
    const [baja] = sacanDeLaLista()
    expect(baja.valores).toEqual([60, ['ana', 'beto'], 3])
    expect(baja.texto).toContain('d.user_id = ANY(?::text[])')
    // Quien ya la hizo no sale de la lista.
    expect(baja.texto).toContain('NOT EXISTS (SELECT 1 FROM quiz_attempts')
  })

  it('con intentos y alguien sumado, no se cierra: se la cerraría también a él', async () => {
    m.destinatarios = [...delReparto, { assignment_id: 60, user_id: 'carla' }]
    m.intentos = 1
    expect(await (await deshacer()).json()).toMatchObject({ cerradas: 0, compartidas: 1 })
    expect(tocanLaTarea()).toHaveLength(0)
  })

  describe('un invitado del reparto que después creó su cuenta', () => {
    beforeEach(() => {
      // El traspaso movió su fila al id nuevo; la práctica sigue guardando el del invitado.
      m.reclamados = [{ id: 'beto', claimed_by_user_id: 'beto-cuenta' }]
      m.destinatarios = [{ assignment_id: 60, user_id: 'ana' }, { assignment_id: 60, user_id: 'beto-cuenta' }]
    })

    it('no cuenta como sumado: la tarea se borra', async () => {
      expect(await (await deshacer()).json()).toMatchObject({ retiradas: 1, compartidas: 0 })
      expect(tocanLaTarea()).toHaveLength(1)
    })

    it('si además hay alguien sumado, sale con los del reparto', async () => {
      m.destinatarios = [...m.destinatarios, { assignment_id: 60, user_id: 'carla' }]
      expect(await (await deshacer()).json()).toMatchObject({ compartidas: 1 })
      expect(sacanDeLaLista()[0].valores).toEqual([60, ['ana', 'beto', 'beto-cuenta'], 3])
    })
  })
})
