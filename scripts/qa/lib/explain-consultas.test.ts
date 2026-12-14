import { describe, expect, it } from 'vitest'
import { esLectura, esSeqScanPreocupante, leerModo, motivoDeRechazo, resumirPlan } from './explain-consultas'

describe('BL5 · argumentos', () => {
  it('sin --env=staging, el modo con ANALYZE no corre', () => {
    expect(motivoDeRechazo([])).toMatch(/--env=staging/)
    expect(motivoDeRechazo(['--env=production'])).toMatch(/--solo-explain/)
    expect(motivoDeRechazo(['--env=staging'])).toBeNull()
  })
  it('--solo-explain no ejecuta nada, así que puede apuntar a otro entorno', () => {
    expect(motivoDeRechazo(['--solo-explain'])).toBeNull()
    expect(leerModo(['--solo-explain', '--env=production'])).toEqual({ modo: 'solo-explain', env: 'production' })
  })
})

describe('BL5 · esLectura', () => {
  it('acepta SELECT y WITH, rechaza escrituras', () => {
    expect(esLectura('SELECT 1')).toBe(true)
    expect(esLectura('-- c\n  WITH x AS (SELECT 1) SELECT * FROM x')).toBe(true)
    expect(esLectura('DELETE FROM users')).toBe(false)
    expect(esLectura('WITH x AS (DELETE FROM users RETURNING 1) SELECT * FROM x')).toBe(false)
  })
})

const PLAN = [
  'GroupAggregate  (cost=1.00..9.00 rows=10 width=8) (actual time=0.5..0.9 rows=4 loops=1)',
  '  Buffers: shared hit=120 read=7',
  '  ->  Seq Scan on quiz_attempts att  (cost=0.00..1.00 rows=900 width=4) (actual time=0.01..0.3 rows=12 loops=1)',
  '        Filter: (user_id = \'secreto\'::text)',
  '        Rows Removed by Filter: 8800',
  '  ->  Index Scan using idx_classrooms_teacher on classrooms c  (cost=0.1..2.0 rows=1 width=4) (actual time=0.01..0.01 rows=1 loops=3)',
  '        Index Cond: (teacher_id = \'secreto\'::text)',
  'Planning Time: 0.250 ms',
  'Execution Time: 1.500 ms',
]

describe('BL5 · resumirPlan', () => {
  const r = resumirPlan(PLAN)
  it('tiempos y buffers del nodo de arriba', () => {
    expect(r.ejecucionMs).toBe(1.5)
    expect(r.planificacionMs).toBe(0.25)
    expect(r.enCache).toBe(120)
    expect(r.leidos).toBe(7)
  })
  it('seq scans con filas y descartadas, e índices usados', () => {
    expect(r.seqScans).toEqual([{ tabla: 'quiz_attempts', filas: 12, descartadas: 8800 }])
    expect(r.indices).toEqual(['idx_classrooms_teacher'])
  })
  it('no guarda condiciones ni filtros (llevan valores)', () => {
    expect(r.nodos.join('\n')).not.toMatch(/secreto|Filter|Index Cond/)
    expect(r.nodos).toHaveLength(3)
  })
  it('solo-explain: sin tiempos de ejecución', () => {
    const s = resumirPlan(['Seq Scan on users  (cost=0.00..5.00 rows=300 width=4)'])
    expect(s.ejecucionMs).toBeNull()
    expect(s.seqScans).toEqual([{ tabla: 'users', filas: 300, descartadas: null }])
  })
})

describe('BL5 · esSeqScanPreocupante', () => {
  it('sólo en tablas grandes y descartando casi todo', () => {
    expect(esSeqScanPreocupante({ tabla: 't', filas: 10, descartadas: 9000 }, 100_000)).toBe(true)
    expect(esSeqScanPreocupante({ tabla: 't', filas: 10, descartadas: 9000 }, 200)).toBe(false)
    expect(esSeqScanPreocupante({ tabla: 't', filas: 5000, descartadas: 0 }, 100_000)).toBe(false)
  })
})
