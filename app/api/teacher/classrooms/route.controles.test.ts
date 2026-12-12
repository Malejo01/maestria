import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS404 · El nombre de un grupo no admite caracteres de control (al crear y al renombrar), igual que el tope de largo de LS272. */
const escrituras = vi.hoisted(() => ({ n: 0 }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => ({ id: 'docente-1', email: 'd@x.invalid' })) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaCrearGrupo: vi.fn(), bloqueoParaGenerar: vi.fn() }))
vi.mock('@/lib/classrooms-server', () => ({
  createUniqueJoinCode: vi.fn(async () => 'ABC234'),
  getOwnedClassroom: vi.fn(async () => ({ id: 5, name: '3.º A', status: 'open', join_code: 'ABC234', teacher_program_id: 3 })),
}))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray) => {
    const t = partes.join('?')
    if (/INSERT|UPDATE/.test(t)) escrituras.n += 1
    if (t.includes('FROM teacher_programs')) return [{ id: 3, subject_name: 'Física', nivel: 'secundario', grado: '3' }]
    return [{ id: 5, teacher_program_id: 3, name: 'x', join_code: 'ABC234', status: 'open', created_at: new Date() }]
  }),
}))

import { POST } from './route'
import { PATCH } from './[id]/route'

const json = (o: unknown) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) })
const crear = (name: unknown) => POST(new Request('http://x/api/teacher/classrooms', json({ teacherProgramId: 3, name })))
const renombrar = (name: unknown) =>
  PATCH(new Request('http://x/api/teacher/classrooms/5', { ...json({ name }), method: 'PATCH' }), { params: Promise.resolve({ id: '5' }) })

beforeEach(() => {
  escrituras.n = 0
})

describe('LS404 · el nombre del grupo no lleva caracteres de control', () => {
  for (const [motivo, nombre] of [['nulo', '3.º\u0000A'], ['salto de línea', '3.º\nA'], ['tabulación', '3.º\tA'], ['DEL', '3.º\u007FA'], ['separador de línea', '3.º\u2028A']] as const) {
    it(`crear con ${motivo}: 400 y no escribe`, async () => {
      const res = await crear(nombre)
      expect(res.status).toBe(400)
      expect(escrituras.n).toBe(0)
    })
    it(`renombrar con ${motivo}: 400 y no escribe`, async () => {
      const res = await renombrar(nombre)
      expect(res.status).toBe(400)
      expect(escrituras.n).toBe(0)
    })
  }

  it('un nombre que no es texto no se guarda como «[object Object]»', async () => {
    expect((await crear({ a: 1 })).status).toBe(400)
    expect((await renombrar(['3.º A'])).status).toBe(400)
    expect(escrituras.n).toBe(0)
  })

  it('un nombre con tildes, comillas y emoji sigue pasando', async () => {
    expect((await crear('3.º «A» — mañana 😀')).status).not.toBe(400)
    expect((await renombrar('3.º «B» — tarde')).status).toBe(200)
  })

  it('sólo espacios sigue siendo 400', async () => {
    expect((await crear('   ')).status).toBe(400)
    expect((await renombrar('   ')).status).toBe(400)
  })
  it('LS404b · el nombre guardado (aunque traiga controles o sea largo) se puede reenviar con otro cambio', async () => {
    const { getOwnedClassroom } = await import('@/lib/classrooms-server')
    const largo = 'G'.repeat(200)
    for (const viejo of ['3.º\u0007A', largo]) {
      vi.mocked(getOwnedClassroom).mockResolvedValueOnce({ id: 5, name: viejo, status: 'open', join_code: 'ABC234', teacher_program_id: 3 } as never)
      const res = await PATCH(new Request('http://x/api/teacher/classrooms/5', { ...json({ name: viejo, status: 'closed' }), method: 'PATCH' }), { params: Promise.resolve({ id: '5' }) })
      expect(res.status).toBe(200)
    }
  })
})
