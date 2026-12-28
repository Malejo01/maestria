import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** L40-c (H4) · Los guardas del servidor: la docente con el plan vencido usa lo de su curso del instituto, y nada más. */
const m = vi.hoisted(() => ({ sql: vi.fn(), disponibles: vi.fn(), cursos: vi.fn() }))

vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles, cursosDeLaDocente: m.cursos }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/avisos-guardados-server', () => ({ avisarMuroAlDocente: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({
  // La docente tiene 7 alumnos propios (grupo 20) y 30 en el grupo del instituto (10).
  contarAlumnosDelDocente: vi.fn(async (_d: string, sin: number[] = []) => (sin.includes(10) ? 7 : 37)),
  lugaresDelDocente: vi.fn(async (_d: string, sin: number[] = []) => {
    const porGrupo = new Map([[10, 30], [20, 7]].filter(([id]) => !sin.includes(id)) as [number, number][])
    return { total: [...porGrupo.values()].reduce((a, b) => a + b, 0), porTipo: { particulares: porGrupo.get(20) ?? 0, cursos: porGrupo.has(10) ? [30] : [] }, porGrupo }
  }),
  lugaresPorGrupoDelDocente: vi.fn(async () => new Map()),
}))

import { cursosSinPlan, esDeUnCursoSinPlan } from './plan-del-curso-server'
import { bloqueoIndividual, bloqueoParaCrearGrupo, bloqueoParaGenerar, bloqueoParaSumarAlumno, lugaresParaImportar, resumenDelPlan } from './planes-server'

const HOY = new Date('2026-12-28T12:00:00Z')
let alumnos = 7
let vence = '2026-11-01T00:00:00Z'

beforeEach(() => {
  vi.stubEnv('MAESTRIA_INSTITUCIONES', '1')
  vi.stubEnv('MAESTRIA_INSTITUCIONES_CURSOS', '1')
  vi.stubEnv('MAESTRIA_PILOTO_GRATIS_HASTA', '2027-03-15')
  vi.stubEnv('ADMIN_EMAILS', '')
  vi.useFakeTimers()
  vi.setSystemTime(HOY)
  alumnos = 7
  vence = '2026-11-01T00:00:00Z'
  m.disponibles.mockReset().mockResolvedValue(true)
  m.cursos.mockReset().mockResolvedValue([{ id: 1, programaId: 5 }])
  m.sql.mockReset()
  m.sql.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    // La materia 100 (grupo 10) es la del curso del instituto.
    if (q.includes('programa_compartido_id = ANY')) return [{ materia_id: 100, grupo_id: 10 }]
    if (q.includes('FROM teacher_quizzes')) return [{ teacher_program_id: 100 }]
    if (q.includes('FROM classroom_members m JOIN classrooms')) return [{ grupo_id: alumnos === 0 ? 20 : 10 }]
    // Plan pago vencido hace rato.
    if (q.includes('FROM users')) return [{ plan_nivel: 1, plan_vence_el: vence, prueba_iniciada_el: null }]
    return []
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('lo que no cuenta', () => {
  it('la materia y el grupo del curso', async () => {
    expect(await cursosSinPlan('d1')).toEqual({ materias: [100], grupos: [10] })
  })

  it('con la función apagada o pasado el piloto, nada (y sin consultar)', async () => {
    vi.stubEnv('MAESTRIA_INSTITUCIONES_CURSOS', '')
    expect(await cursosSinPlan('d1')).toEqual({ materias: [], grupos: [] })
    vi.stubEnv('MAESTRIA_INSTITUCIONES_CURSOS', '1')
    vi.setSystemTime(new Date('2027-03-20T12:00:00Z'))
    expect(await cursosSinPlan('d1')).toEqual({ materias: [], grupos: [] })
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('sin cursos abiertos o si la lectura falla, la regla de siempre', async () => {
    m.cursos.mockResolvedValue([])
    expect(await esDeUnCursoSinPlan('d1', { materiaId: 100 })).toBe(false)
    m.cursos.mockRejectedValue(new Error('base caída'))
    expect(await esDeUnCursoSinPlan('d1', { materiaId: 100 })).toBe(false)
  })

  it('por materia, grupo, cuestionario o alumno; no por lo ajeno al curso', async () => {
    for (const pedido of [{ materiaId: 100 }, { grupoId: 10 }, { cuestionarioId: 3 }, { alumnoId: 'a1' }]) {
      expect(await esDeUnCursoSinPlan('d1', pedido)).toBe(true)
    }
    expect(await esDeUnCursoSinPlan('d1', { materiaId: 200, grupoId: 20 })).toBe(false)
    alumnos = 0
    expect(await esDeUnCursoSinPlan('d1', { alumnoId: 'a1' })).toBe(false)
  })
})

describe('los guardas del plan', () => {
  it('generar: pasa en el curso del instituto y sigue frenando en lo propio', async () => {
    expect(await bloqueoParaGenerar('d1', 'd@x.com', {}, { cuestionario: true, curso: { materiaId: 100 } })).toBeNull()
    expect(await bloqueoParaGenerar('d1', 'd@x.com', {}, { cuestionario: true, curso: { materiaId: 200 } })).toMatchObject({ status: 402 })
    expect(await bloqueoParaGenerar('d1', 'd@x.com')).toMatchObject({ status: 402 })
  })

  it('pasado el piloto, el curso del instituto vuelve a la regla de siempre', async () => {
    vi.setSystemTime(new Date('2027-03-20T12:00:00Z'))
    expect(await bloqueoParaGenerar('d1', 'd@x.com', {}, { curso: { materiaId: 100 } })).toMatchObject({ status: 402 })
  })

  it('sumar e importar alumnos al grupo del instituto: sin tope; a uno propio, el de siempre', async () => {
    expect(await bloqueoParaSumarAlumno('d1', 'd@x.com', { grupoId: 10 })).toBeNull()
    expect(await lugaresParaImportar('d1', 'd@x.com', 10)).toEqual({ libres: null, limite: null })
    expect(await bloqueoParaSumarAlumno('d1', 'd@x.com', { grupoId: 20 })).toMatchObject({ status: 402 })
  })

  it('los alumnos del instituto no suman al cupo personal (con 2 propios, sigue gratis y no «vencido»)', async () => {
    vi.stubEnv('MAESTRIA_CUPO_GRATIS', '7')
    const resumen = await resumenDelPlan('d1', 'd@x.com')
    expect(resumen).toMatchObject({ estado: 'gratis', alumnos: 7 })
  })
})

describe('LS443 y consultas de más', () => {
  const textos = () => m.sql.mock.calls.map(([p]) => (p as TemplateStringsArray).join('?'))

  it('las lecturas de materias, grupos y alumnos llevan LIMIT', async () => {
    await esDeUnCursoSinPlan('d1', { alumnoId: 'a1' })
    await esDeUnCursoSinPlan('d1', { invitacionId: 4 })
    const listas = textos().filter((q) => q.includes('programa_compartido_id = ANY') || q.includes('JOIN classrooms c'))
    expect(listas.length).toBeGreaterThanOrEqual(3)
    for (const q of listas) expect(q).toMatch(/LIMIT \d+/)
  })

  it('con el plan al día no se pregunta por los cursos', async () => {
    vence = '2027-06-01T00:00:00Z'
    const curso = vi.fn(async () => ({ materiaId: 100 }))
    expect(await bloqueoParaGenerar('d1', 'd@x.com', {}, { cuestionario: true, curso })).toBeNull()
    expect(await bloqueoIndividual('d1', 'd@x.com', curso)).toBeNull()
    expect(await bloqueoParaCrearGrupo('d1', 'd@x.com', curso)).toBeNull()
    expect(curso).not.toHaveBeenCalled()
    expect(m.cursos).not.toHaveBeenCalled()
  })
})
