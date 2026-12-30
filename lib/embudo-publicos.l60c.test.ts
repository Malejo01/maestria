/** L60-4 · El embudo por público: autodidacta y docente de curso. Datos ficticios. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ respuestas: [] as unknown[], textos: [] as string[] }))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray) => {
    m.textos.push(partes.join('?').replace(/\s+/g, ' '))
    const r = m.respuestas.length > 1 ? m.respuestas.shift() : m.respuestas[0]
    if (r instanceof Error) throw r
    return r ?? []
  }),
}))

import { cohortesDePublico, esDocenteDeCurso, PASOS_AUTODIDACTA } from './embudo-publicos'
import { autodidactasDelEmbudo, docentesDeCursoDelEmbudo } from './embudo-publicos-server'

beforeEach(() => {
  m.respuestas = [[]]
  m.textos = []
  vi.stubEnv('ADMIN_EMAILS', 'jefa@staging.invalid')
})
afterEach(() => vi.unstubAllEnvs())

describe('quién es docente de curso (el criterio de planes.ts)', () => {
  const es = (planTipo: unknown, modalidad: unknown, conCursoDelInstituto = false) => esDocenteDeCurso({ planTipo, modalidad, conCursoDelInstituto })

  it('solo si marcó «curso»: sin dato o particular no, salvo plan Aula o curso del instituto', () => {
    expect([es(null, 'curso'), es(null, null), es(null, undefined), es(null, 'particular')]).toEqual([true, false, false, false])
    expect([es('aula', 'particular'), es(null, 'particular', true)]).toEqual([true, true])
  })
})

describe('cohortes', () => {
  const p = (registro: string, canal: string | null, ...hechos: string[]) => ({ id: registro + canal, registro, canal, pasos: Object.fromEntries(PASOS_AUTODIDACTA.map((x) => [x, x === 'registro' || hechos.includes(x)])) as Record<(typeof PASOS_AUTODIDACTA)[number], boolean> })

  it('por semana de registro (lunes) y canal, la más nueva arriba, con su total', () => {
    const r = cohortesDePublico([p('2026-12-07T15:00:00Z', null, 'diagnostico'), p('2026-12-09T15:00:00Z', null, 'pase'), p('2026-12-15T15:00:00Z', null)], PASOS_AUTODIDACTA)
    expect(r.filas.map((f) => [f.semana, f.canal, f.conteos.registro, f.conteos.diagnostico, f.conteos.pase])).toEqual([
      ['2026-12-14', 'sin-dato', 1, 0, 0],
      ['2026-12-07', 'sin-dato', 2, 1, 1],
    ])
    expect(r.total).toEqual({ registro: 3, diagnostico: 1, dosPracticas: 0, pase: 1 })
  })
})

const autodidacta = (extra: Record<string, unknown> = {}) => ({ id: 'a1', email: 'a1@staging.invalid', registro: '2026-12-01T12:00:00Z', origen: null, diagnostico: true, practicas: 2, pase: false, ...extra })

describe('autodidactasDelEmbudo', () => {
  it('cuenta los pasos, saca a los admins y no devuelve nombre ni email', async () => {
    m.respuestas = [[autodidacta(), autodidacta({ id: 'a2', practicas: 1 }), autodidacta({ id: 'jefa', email: 'JEFA@staging.invalid' })]]
    const r = await autodidactasDelEmbudo()
    expect(r.map((x) => x.pasos.dosPracticas)).toEqual([true, false])
    expect(Object.keys(r[0]).sort()).toEqual(['canal', 'id', 'pasos', 'registro'])
    expect(m.textos[0]).not.toMatch(/\bname\b/)
  })

  it('pide la materia personal, sin docentes, invitados ni ejemplos', async () => {
    await autodidactasDelEmbudo()
    const t = m.textos[0]
    expect(t).toContain("<> 'DOCENTE'")
    expect(t).toContain("to_jsonb(p) ->> 'personal'")
    expect(t).toContain("to_jsonb(u) ->> 'ejemplo'")
    expect(t).toContain("to_jsonb(p) ->> 'ejemplo'")
    expect(t).toContain('pases_del_instituto')
  })

  it('sin la tabla de pases del instituto, cuenta igual', async () => {
    m.respuestas = [Object.assign(new Error('x'), { code: '42P01' }), [autodidacta({ pase: true })]]
    expect((await autodidactasDelEmbudo())[0].pasos.pase).toBe(true)
    expect(m.textos[1]).not.toContain('pases_del_instituto')
  })
})

const docente = (extra: Record<string, unknown> = {}) => ({ id: 'd1', email: 'd1@staging.invalid', registro: '2026-12-01T12:00:00Z', origen: null, plan_tipo: null, modalidad: 'curso', curso_instituto: null, grupo: '2026-12-02T00:00:00Z', tarea: '2026-12-03T00:00:00Z', primer_alumno: null, ...extra })

describe('docentesDeCursoDelEmbudo', () => {
  it('deja afuera a la particular y a los admins; el curso puede ser el del instituto', async () => {
    m.respuestas = [[docente(), docente({ id: 'd2', modalidad: 'particular' }), docente({ id: 'd3', modalidad: 'particular', curso_instituto: '2026-12-02T00:00:00Z', grupo: null, tarea: null }), docente({ id: 'j', email: 'jefa@staging.invalid' })]]
    const r = await docentesDeCursoDelEmbudo()
    expect(r.map((x) => [x.id, x.pasos.curso, x.pasos.tarea, x.pasos.primerAlumno])).toEqual([
      ['d1', true, true, false],
      ['d3', true, false, false],
    ])
  })

  it('sin la tabla de cursos del instituto, cuenta igual', async () => {
    m.respuestas = [Object.assign(new Error('x'), { code: '42P01' }), [docente()]]
    expect(await docentesDeCursoDelEmbudo()).toHaveLength(1)
    expect(m.textos[1]).not.toContain('cursos_institucion')
  })
})
