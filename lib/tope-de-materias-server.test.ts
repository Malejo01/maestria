import { beforeEach, describe, expect, it, vi } from 'vitest'

/** CQ2 · el conteo del tope y la transacción de crearMateriaPersonal. Base simulada. */
const m = vi.hoisted(() => ({ sql: vi.fn(), transaction: vi.fn(), tiene074: vi.fn(), tiene076: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: Object.assign(m.sql, { transaction: m.transaction }) }))
vi.mock('@/lib/valvulas-institucion', () => ({ tieneLa074: m.tiene074, tieneLa076: m.tiene076 }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDeLaMateria: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ tieneLa076: vi.fn() }))

import { materiasQueCuentan } from './tope-de-materias-server'
import { crearMateriaPersonal } from './autodidacta-server'

const texto = (n: number) => (m.sql.mock.calls[n][0] as TemplateStringsArray).join('?')
const DATOS = { nombre: 'Física', fechaExamen: '2027-03-01', unidades: [{ name: 'U1', topics: [{ name: 'T1' }] }] }

beforeEach(() => {
  vi.clearAllMocks()
  m.tiene074.mockResolvedValue(true)
  m.tiene076.mockResolvedValue(true)
  m.sql.mockImplementation((partes: TemplateStringsArray) => ({ texto: partes.join('?') }))
})

describe('CQ2 · materiasQueCuentan', () => {
  it('cuenta las activas y las archivadas, y deja afuera las de un curso y las de una institución', async () => {
    m.sql.mockResolvedValue([{ n: 4 }])
    expect(await materiasQueCuentan('alu')).toBe(4)
    const t = texto(0)
    expect(t).toMatch(/status IN \('active', 'archived'\)/)
    expect(t).toMatch(/personal = TRUE/)
    expect(t).toMatch(/p\.curso_id IS NULL/)
    expect(t).toMatch(/institucion_id IS NOT NULL/)
    expect(m.sql.mock.calls[0]).toContain('alu')
  })
  it('sin la 074 (pero con la 076) cuenta sin la condición de la institución, y sin fallar', async () => {
    m.tiene074.mockResolvedValue(false)
    m.sql.mockResolvedValue([{ n: 6 }])
    expect(await materiasQueCuentan('alu')).toBe(6)
    expect(texto(0)).toMatch(/p\.curso_id IS NULL/)
  })
  it('sin la 076 el texto no nombra curso_id (la columna no existe) y cuenta la institución si hay 074', async () => {
    m.tiene076.mockResolvedValue(false)
    m.sql.mockResolvedValue([{ n: 3 }])
    expect(await materiasQueCuentan('alu')).toBe(3)
    expect(texto(0)).not.toMatch(/curso_id/)
    expect(texto(0)).toMatch(/institucion_id IS NOT NULL/)
  })
  it('sin la 076 ni la 074 cuenta sin ninguna condición (lo más estricto)', async () => {
    m.tiene076.mockResolvedValue(false)
    m.tiene074.mockResolvedValue(false)
    m.sql.mockResolvedValue([{ n: 6 }])
    expect(await materiasQueCuentan('alu')).toBe(6)
    expect(texto(0)).not.toMatch(/curso_id|institucion_id/)
  })
})

describe('CQ2 · crearMateriaPersonal con tope', () => {
  it('el candado va primero y el INSERT condicionado después, en la misma transacción', async () => {
    m.transaction.mockResolvedValue([[{}], [{ id: 77 }]])
    expect(await crearMateriaPersonal('alu', DATOS, { conTope: 5 })).toBe(77)
    expect(m.transaction).toHaveBeenCalledTimes(1)
    const [candado, insertar] = m.transaction.mock.calls[0][0] as { texto: string }[]
    expect(candado.texto).toMatch(/pg_advisory_xact_lock\(hashtextextended\(\?::text, 0\)\)/)
    expect(insertar.texto).toMatch(/INSERT INTO teacher_programs/)
    expect(insertar.texto).toMatch(/COUNT\(\*\)::int[\s\S]*\) < \?::int/)
    const llamadas = m.sql.mock.calls
    expect(llamadas[0]).toContain('materias:alu')
    expect(llamadas.some((c) => c.includes(5))).toBe(true)
  })
  it('con el tope lleno el INSERT no devuelve fila: da «tope»', async () => {
    m.transaction.mockResolvedValue([[{}], []])
    expect(await crearMateriaPersonal('alu', DATOS, { conTope: 5 })).toBe('tope')
  })
  it('dos pedidos a la vez con 4 dejan 5: el segundo, que corre con el candado liberado, ve 5 y no inserta', async () => {
    // Base simulada con candado: cada transacción espera a la anterior y el INSERT mira las filas ya confirmadas.
    let filas = 4
    let cola: Promise<unknown> = Promise.resolve()
    m.transaction.mockImplementation(() => {
      const turno = cola.then(() => (filas < 5 ? (filas++, [[{}], [{ id: filas }]]) : [[{}], []]))
      cola = turno
      return turno
    })
    const [a, b] = await Promise.all([crearMateriaPersonal('alu', DATOS, { conTope: 5 }), crearMateriaPersonal('alu', DATOS, { conTope: 5 })])
    expect([a, b].filter((x) => x === 'tope')).toHaveLength(1)
    expect(filas).toBe(5)
  })
  it('sin la opción, como siempre: un INSERT suelto, sin transacción (el portal y el curso no la pasan)', async () => {
    m.sql.mockResolvedValue([{ id: 9 }])
    expect(await crearMateriaPersonal('alu', DATOS)).toBe(9)
    expect(m.transaction).not.toHaveBeenCalled()
    expect(texto(0)).not.toMatch(/COUNT/)
  })
})
