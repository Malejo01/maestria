import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS499 · PATCH y DELETE /api/teacher/classrooms/[id]. Solo la dueña del grupo lo edita o lo borra: la base simulada
 * anota las consultas y se exige que todo UPDATE/DELETE lleve el id de la docente de la sesión.
 */
const { getTeacherViewer, getOwnedClassroom, createUniqueJoinCode, consultas, base, captureRouteFailure, bloqueoParaCrearGrupo } = vi.hoisted(() => ({
  bloqueoParaCrearGrupo: vi.fn(),
  getTeacherViewer: vi.fn(),
  getOwnedClassroom: vi.fn(),
  createUniqueJoinCode: vi.fn(),
  captureRouteFailure: vi.fn(),
  consultas: [] as { texto: string; valores: unknown[] }[],
  base: { filas: [] as unknown[], falla: false },
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/classrooms-server', () => ({ getOwnedClassroom, createUniqueJoinCode }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaCrearGrupo }))
vi.mock('@/lib/db', () => ({
  sql: async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    consultas.push({ texto: partes.join('?').replace(/\s+/g, ' ').trim(), valores })
    if (base.falla) throw new Error('base caída')
    return base.filas
  },
}))

import { DELETE, PATCH } from './route'

const params = (id: string) => ({ params: Promise.resolve({ id }) })
const patch = (cuerpo: unknown) => new Request('http://x', { method: 'PATCH', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) })
const propio = { id: 4, name: '3° A', status: 'open', join_code: 'ABC123' }
const escrituras = () => consultas.filter((q) => /^(UPDATE|DELETE)/i.test(q.texto))

beforeEach(() => {
  vi.clearAllMocks()
  consultas.length = 0
  base.filas = []
  base.falla = false
  getTeacherViewer.mockResolvedValue({ id: 'doc-1' })
  getOwnedClassroom.mockResolvedValue(propio)
  createUniqueJoinCode.mockResolvedValue('NUEVO1')
})

describe('LS499 · PATCH /api/teacher/classrooms/[id]', () => {
  it('sin ser docente: 403 y no se consulta nada', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await PATCH(patch({ name: 'x' }), params('4'))).status).toBe(403)
    expect(getOwnedClassroom).not.toHaveBeenCalled()
    expect(consultas).toEqual([])
  })

  it('un id que no es del rango de la base: 400', async () => {
    for (const id of ['x', '0', '-2', '99999999999']) expect((await PATCH(patch({ name: 'x' }), params(id))).status).toBe(400)
    expect(getOwnedClassroom).not.toHaveBeenCalled()
  })

  it('un grupo de otra docente: 404, sin leer el cuerpo ni escribir', async () => {
    getOwnedClassroom.mockResolvedValue(null)
    expect((await PATCH(patch({ name: 'Mío ahora' }), params('4'))).status).toBe(404)
    expect(getOwnedClassroom).toHaveBeenCalledWith(4, 'doc-1')
    expect(consultas).toEqual([])
  })

  it('cuerpo ilegible o nombre vacío o pasado de largo: 400 sin escribir', async () => {
    for (const cuerpo of ['no es json', { name: '   ' }, { name: 'x'.repeat(500) }, { name: { a: 1 } }]) {
      expect((await PATCH(patch(cuerpo), params('4'))).status).toBe(400)
    }
    expect(escrituras()).toEqual([])
  })

  it('camino feliz: renombra y cierra, y el UPDATE lleva el id de la docente', async () => {
    base.filas = [{ id: 4, name: 'Nuevo', status: 'closed' }]
    const res = await PATCH(patch({ name: 'Nuevo', status: 'closed' }), params('4'))
    expect(res.status).toBe(200)
    expect((await res.json()).classroom).toMatchObject({ id: 4, name: 'Nuevo' })
    expect(escrituras()).toHaveLength(1)
    expect(escrituras()[0].valores).toEqual(expect.arrayContaining(['Nuevo', 'closed', 'ABC123', 4, 'doc-1']))
  })

  it('regenerar el código usa uno nuevo; un estado desconocido deja el actual', async () => {
    base.filas = [{ id: 4 }]
    await PATCH(patch({ regenerateCode: true, status: 'borrado' }), params('4'))
    expect(escrituras()[0].valores).toEqual(expect.arrayContaining(['NUEVO1', 'open']))
  })

  it('la base falla: 500 y se informa', async () => {
    base.falla = true
    expect((await PATCH(patch({ name: 'Nuevo' }), params('4'))).status).toBe(500)
    expect(captureRouteFailure).toHaveBeenCalledOnce()
  })
})

describe('LS499 · DELETE /api/teacher/classrooms/[id]', () => {
  it('sin ser docente: 403', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await DELETE(new Request('http://x'), params('4'))).status).toBe(403)
    expect(consultas).toEqual([])
  })

  it('id inválido: 400 sin consultar', async () => {
    expect((await DELETE(new Request('http://x'), params('abc'))).status).toBe(400)
    expect(consultas).toEqual([])
  })

  it('un grupo de otra docente: el DELETE filtra por dueña, no borra nada y responde 404', async () => {
    base.filas = []
    const res = await DELETE(new Request('http://x'), params('4'))
    expect(res.status).toBe(404)
    expect(escrituras()).toHaveLength(1)
    expect(escrituras()[0].valores).toEqual([4, 'doc-1'])
    expect(escrituras()[0].texto).toContain('teacher_id =')
  })

  it('camino feliz: borra el propio con el id de la docente', async () => {
    base.filas = [{ id: 4 }]
    const res = await DELETE(new Request('http://x'), params('4'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true })
    expect(escrituras()[0].valores).toEqual([4, 'doc-1'])
  })

  it('la base falla: 500 y se informa', async () => {
    base.falla = true
    expect((await DELETE(new Request('http://x'), params('4'))).status).toBe(500)
    expect(captureRouteFailure).toHaveBeenCalledOnce()
  })
})

describe('EQE5.7 · reabrir un curso se frena con el tope, igual que crear uno', () => {
  const cerrado = { ...propio, status: 'closed', teacher_program_id: 9 }
  const tope = () => Response.json({ error: 'Ya tenés todos los cursos de tu plan.', plan: { motivo: 'sin_cursos' } }, { status: 402 })

  beforeEach(() => {
    getTeacherViewer.mockResolvedValue({ id: 'doc-1', email: 'profe@example.com' })
    getOwnedClassroom.mockResolvedValue(cerrado)
    bloqueoParaCrearGrupo.mockResolvedValue(null)
  })

  it('con el tope alcanzado: el mismo 402 que al crear, y no escribe', async () => {
    bloqueoParaCrearGrupo.mockResolvedValue(tope())
    const res = await PATCH(patch({ status: 'open' }), params('4'))
    expect(res.status).toBe(402)
    expect(await res.json()).toMatchObject({ plan: { motivo: 'sin_cursos' } })
    expect(escrituras()).toEqual([])
    expect(bloqueoParaCrearGrupo).toHaveBeenCalledWith('doc-1', 'profe@example.com', { grupoId: 4, materiaId: 9 })
  })

  it('con lugar (o exenta, o curso del instituto: la función devuelve null) se reabre', async () => {
    expect((await PATCH(patch({ status: 'open' }), params('4'))).status).toBe(200)
    expect(escrituras()).toHaveLength(1)
  })

  it('el grupo de ejemplo no cuenta en el tope: se reabre', async () => {
    bloqueoParaCrearGrupo.mockResolvedValue(tope())
    base.filas = [{ ejemplo: 'true' }]
    expect((await PATCH(patch({ status: 'open' }), params('4'))).status).toBe(200)
  })

  it.each([
    ['uno ya abierto', propio, { status: 'open' }],
    ['cerrar', propio, { status: 'closed' }],
    ['renombrar uno cerrado', cerrado, { name: '4° B' }],
  ])('%s no mira el tope', async (_caso, grupo, cuerpo) => {
    getOwnedClassroom.mockResolvedValue(grupo)
    expect((await PATCH(patch(cuerpo), params('4'))).status).toBe(200)
    expect(bloqueoParaCrearGrupo).not.toHaveBeenCalled()
  })
})
