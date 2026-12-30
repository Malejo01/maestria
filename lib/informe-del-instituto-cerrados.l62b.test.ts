import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * L62-5 · El informe se lee al final del piloto, con cursos ya cerrados: cuentan las tareas de los que estuvieron abiertos en algún
 * momento del período. El doble de la base aplica la regla con los parámetros que recibe la consulta de cursos.
 */
const m = vi.hoisted(() => {
  const query = vi.fn()
  const transaction = vi.fn(async (armar: (txn: { query: (t: string, p?: unknown[]) => Promise<unknown> }) => Promise<unknown>[]) => Promise.all(armar({ query: (t, p) => query(t, p) })))
  return { query, sql: Object.assign(vi.fn(), { query, transaction }) }
})
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/cursos-institucion-server', async (original) => ({ ...(await original<typeof import('@/lib/cursos-institucion-server')>()), cursosDisponibles: async () => true }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { gruposDeSusCursos } from './plan-del-curso-server'
import { leerInformeDelInstituto } from './informe-del-instituto-server'

const ventana = { desde: '2027-02-08', hasta: '2027-03-12', turno: null, indice: null, origen: 'piloto' as const }
// Tres cursos de la misma docente, cada uno sobre su programa, con su grupo (programa + 100) y una tarea dentro del período.
const CURSOS = [
  { programaId: 1, creado: '2027-02-01', cerrado: '2027-03-01' }, // cerrado dentro del período
  { programaId: 2, creado: '2026-08-01', cerrado: '2026-12-20' }, // cerrado antes
  { programaId: 3, creado: '2027-03-20', cerrado: null }, // abierto después
  { programaId: 4, creado: '2027-02-10', cerrado: null }, // abierto hoy
]
let consultaDeCursos = ''

beforeEach(() => {
  vi.stubEnv('MAESTRIA_INSTITUCIONES', '1')
  vi.stubEnv('MAESTRIA_INSTITUCIONES_CURSOS', '1')
  m.sql.mockReset()
  m.sql.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const q = partes.join('?')
    if (q.includes('FROM cursos_institucion c')) {
      consultaDeCursos = q
      const [, desde, hasta] = valores as [string, string | null, string | null]
      return CURSOS.filter((c) => (c.cerrado === null || (desde != null && c.cerrado >= desde)) && (hasta == null || c.creado <= hasta))
        .map((c) => ({ id: c.programaId, programa_compartido_id: c.programaId, creado_el: c.creado }))
    }
    if (q.includes('programa_compartido_id = ANY')) return (valores[1] as number[]).map((p) => ({ materia_id: p, grupo_id: p + 100 }))
    return []
  })
  m.query.mockReset()
  m.query.mockImplementation(async (texto: string, parametros?: unknown[]) => {
    if (texto.startsWith('SELECT user_id FROM miembros_institucion')) return [{ user_id: 'ana' }]
    // Una tarea por grupo de los que se piden.
    if (texto.includes('classroom_assignments')) return [{ docentes: 8, tareas: (parametros![3] as number[]).length * 5, cursos_abiertos: 8, cursos_cerrados: 8 }]
    if (texto.includes('to_regclass') || texto.includes('information_schema')) return [{ hay: true }]
    return []
  })
})
afterEach(() => vi.unstubAllEnvs())

const gruposPedidos = () => m.query.mock.calls.find((c) => String(c[0]).includes('classroom_assignments'))![1][3] as number[]

describe('L62-5 · el informe y los cursos cerrados', () => {
  it('cuenta las tareas de un curso cerrado dentro del período, y no las de uno cerrado antes ni las de uno abierto después', async () => {
    const r = await leerInformeDelInstituto(9, ventana)
    if (r === 'sin_migracion') throw new Error('no')
    expect(gruposPedidos().sort()).toEqual([101, 104])
    expect(r.actividad?.tareas).toBe(10)
    // Los días se comparan en hora argentina, y un curso cerrado cuenta aunque su programa ya esté archivado.
    expect(consultaDeCursos.match(/America\/Argentina\/Buenos_Aires/g)).toHaveLength(2)
    expect(consultaDeCursos).toContain("c.cerrado_el IS NOT NULL OR (p.institucion_id = c.institucion_id AND p.estado = 'publicado')")
  })

  it('sin la opción siguen siendo solo los abiertos hoy (lo que usa el plan)', async () => {
    expect((await gruposDeSusCursos('ana')).grupos).toEqual([103, 104])
  })
})
