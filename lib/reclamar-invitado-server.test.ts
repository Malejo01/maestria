import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * CX1 · El traspaso del invitado a la cuenta, movido de la ruta del claim sin cambiar. Datos ficticios.
 * DC1 · Todo lo que escribe va en UNA `sql.transaction`; una sentencia «suelta» es una que alguien espera (`then`) fuera de ella.
 */
const m = vi.hoisted(() => ({
  sql: vi.fn(),
  tx: vi.fn(),
  orden: [] as string[],
  sueltas: [] as string[],
  traspasar: vi.fn(),
  armar: vi.fn(),
  racha: vi.fn(),
  contexto: vi.fn(),
}))
vi.mock('@/lib/db', () => ({ sql: Object.assign(m.sql, { transaction: m.tx }) }))
vi.mock('@/lib/destinatario-server', () => ({
  traspasarDeInvitadoACuenta: m.traspasar,
  consultasDelTraspasoDeInvitado: m.armar,
  destinatarioDisponible: async () => true,
}))
vi.mock('@/lib/destinatarios-server', () => ({ tieneLa052: async () => true }))
vi.mock('@/lib/cursos-institucion-server', () => ({ tieneLa076: async () => true }))
vi.mock('@/lib/valvulas-institucion', () => ({ tieneLa079: async () => true }))
vi.mock('@/lib/programas-compartidos-banco-server', () => ({ tieneLa080: async () => true }))
vi.mock('@/lib/resultados-de-examen-server', () => ({ tieneLa082: async () => true }))
vi.mock('@/lib/racha-server', () => ({ pasarRachaDeInvitado: m.racha }))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: m.contexto }))

import { nombresParaElTraspaso, reclamarInvitado } from './reclamar-invitado-server'

const CLAVES = ['LEFT JOIN users s', 'UPDATE quiz_attempts', 'UPDATE student_misconceptions', 'INSERT INTO rachas_alumno', 'DELETE FROM classroom_members', 'UPDATE classroom_members', 'UPDATE ai_usage_log', 'FROM autodidacta_resultados', 'UPDATE users SET claimed_by_user_id']
/** Una sentencia armada: no hace nada hasta que alguien la espera; si la esperan, queda anotada como suelta. */
const sentencia = (clave: string) => ({ clave, then: (ok: (v: unknown) => void) => { m.sueltas.push(clave); m.orden.push(clave); ok(clave === 'UPDATE quiz_attempts' ? [{ id: 1 }] : []) } })

let lectura: unknown[] = []
beforeEach(() => {
  vi.clearAllMocks()
  m.orden.length = 0
  m.sueltas.length = 0
  lectura = [{ id: 'stg-cx1-inv', claimed_by_user_id: null }]
  m.sql.mockImplementation((partes: TemplateStringsArray) => {
    const texto = partes.join('?')
    const clave = CLAVES.find((c) => texto.includes(c))!
    if (clave === 'LEFT JOIN users s') return Promise.resolve(lectura).then((r) => (m.orden.push(clave), r))
    return sentencia(clave)
  })
  m.armar.mockImplementation(() => [sentencia('traspaso')])
  m.tx.mockImplementation(async (qs: { clave: string }[]) => {
    m.orden.push(`tx[${qs.map((q) => q.clave).join(' | ')}]`)
    return qs.map((q) => (q.clave === 'UPDATE quiz_attempts' ? [{ id: 1 }, { id: 2 }] : q.clave === 'UPDATE classroom_members' ? [{ id: 9 }] : []))
  })
  m.traspasar.mockImplementation(async () => void m.orden.push('traspasar'))
  m.racha.mockImplementation(async () => void m.orden.push('racha'))
  m.contexto.mockImplementation(async () => void m.orden.push('contexto'))
})

describe('reclamarInvitado (CX1, DC1)', () => {
  it('1 · con todas las migraciones, todo lo que escribe sale dentro de UNA transacción y no se espera ninguna sentencia suelta', async () => {
    const r = await reclamarInvitado('stg-cx1-cta', 'stg-cx1-inv', 'Ana')
    expect(r).toEqual({ claimed: true, movedAttempts: 2, movedMemberships: 1, movedResults: 0 })
    expect(m.tx).toHaveBeenCalledTimes(1)
    expect(m.sueltas).toEqual([])
    expect(m.traspasar).not.toHaveBeenCalled()
    expect(m.racha).not.toHaveBeenCalled()
    expect(m.armar).toHaveBeenCalledWith('stg-cx1-inv', 'stg-cx1-cta', { la052: true, la076: true, la079: true, la028: true, la080: true, la082: true })
    expect(m.contexto).toHaveBeenCalledWith('stg-cx1-cta')
  })

  it('2 · el orden dentro de la transacción es el de siempre (reemplaza al de «las sentencias salen en el mismo orden»), con claimed_by al final y el contexto después', async () => {
    await reclamarInvitado('stg-cx1-cta', 'stg-cx1-inv', 'Ana')
    expect(m.orden).toEqual([
      'LEFT JOIN users s',
      'tx[UPDATE quiz_attempts | UPDATE student_misconceptions | INSERT INTO rachas_alumno | DELETE FROM classroom_members | UPDATE classroom_members | UPDATE ai_usage_log | FROM autodidacta_resultados | traspaso | UPDATE users SET claimed_by_user_id]',
      'contexto',
    ])
  })

  it.each(['42P01', '42703'])('3 · con %s (falta una migración) hace el camino paso a paso de siempre y termina con claimed: true', async (code) => {
    m.tx.mockRejectedValueOnce(Object.assign(new Error('no existe'), { code }))
    const r = await reclamarInvitado('stg-cx1-cta', 'stg-cx1-inv', 'Ana')
    expect(r).toEqual({ claimed: true, movedAttempts: 1, movedMemberships: 0, movedResults: 0 })
    expect(m.orden).toEqual([
      'LEFT JOIN users s',
      'UPDATE quiz_attempts',
      'UPDATE student_misconceptions',
      'racha',
      'DELETE FROM classroom_members',
      'UPDATE classroom_members',
      'UPDATE ai_usage_log',
      'FROM autodidacta_resultados',
      'traspasar',
      'UPDATE users SET claimed_by_user_id',
      'contexto',
    ])
    expect(m.traspasar).toHaveBeenCalledWith('stg-cx1-inv', 'stg-cx1-cta')
  })

  it('4 · con otro error lanza: ninguna sentencia suelta, no se escribe claimed_by y no hay contexto', async () => {
    m.tx.mockRejectedValueOnce(Object.assign(new Error('caída'), { code: '08006' }))
    await expect(reclamarInvitado('stg-cx1-cta', 'stg-cx1-inv', null)).rejects.toThrow('caída')
    expect(m.sueltas).toEqual([])
    expect(m.orden).not.toContain('UPDATE users SET claimed_by_user_id')
    expect(m.contexto).not.toHaveBeenCalled()
  })

  it('la sentencia final lleva `claimed_by_user_id IS NULL` (dos pedidos con cuentas distintas no se pisan), en la transacción y en el respaldo', async () => {
    const textos: string[] = []
    const base = m.sql.getMockImplementation()!
    m.sql.mockImplementation((partes: TemplateStringsArray, ...v: unknown[]) => {
      if (partes.join('?').includes('UPDATE users SET claimed_by_user_id')) textos.push(partes.join('?'))
      return base(partes, ...v)
    })
    await reclamarInvitado('stg-cx1-cta', 'stg-cx1-inv', null)
    m.tx.mockRejectedValueOnce(Object.assign(new Error('no existe'), { code: '42P01' }))
    await reclamarInvitado('stg-cx1-cta', 'stg-cx1-inv', null)
    expect(textos).toHaveLength(3) // 1 de la primera transacción + 1 armada en la segunda (que falló) + 1 del respaldo
    for (const t of textos) expect(t).toMatch(/WHERE id = \? AND claimed_by_user_id IS NULL/)
  })

  it('un invitado ya reclamado da ya_reclamado y no mueve nada', async () => {
    lectura = [{ id: 'stg-cx1-inv', claimed_by_user_id: 'otra', sucesor_id: null }]
    expect(await reclamarInvitado('stg-cx1-cta', 'stg-cx1-inv', null)).toEqual({ claimed: false, reason: 'ya_reclamado' })
    expect(m.orden).toEqual(['LEFT JOIN users s'])
    expect(m.tx).not.toHaveBeenCalled()
  })

  it('un invitado que no existe tampoco mueve nada', async () => {
    lectura = []
    expect(await reclamarInvitado('stg-cx1-cta', 'stg-cx1-inv', null)).toEqual({ claimed: false, reason: 'ya_reclamado' })
    expect(m.tx).not.toHaveBeenCalled()
    expect(m.armar).not.toHaveBeenCalled()
  })

  it('BS0b2: un invitado unido a otro vigente sigue UN solo salto, y traspasa lo del vigente', async () => {
    lectura = [{ id: 'stg-cx1-inv', claimed_by_user_id: 'stg-cx1-viejo', sucesor_id: 'stg-cx1-viejo' }]
    await reclamarInvitado('stg-cx1-cta', 'stg-cx1-inv', null)
    expect(m.armar).toHaveBeenCalledTimes(1)
    expect(m.armar).toHaveBeenCalledWith('stg-cx1-viejo', 'stg-cx1-cta', expect.any(Object))
    expect(m.orden.filter((o) => o === 'LEFT JOIN users s')).toHaveLength(1)
  })
})

describe('nombresParaElTraspaso (CZ1)', () => {
  it('lee los tres nombres de la base en una sola consulta que no escribe', async () => {
    m.sql.mockResolvedValueOnce([{ invitada: 'Ana Cz', claimed_by_user_id: null, vigente_id: null, vigente: null, cuenta: 'Bea Cz' }])
    expect(await nombresParaElTraspaso('stg-cz1-inv', 'stg-cz1-cta')).toEqual({ invitada: 'Ana Cz', vigente: null, cuenta: 'Bea Cz' })
    expect(m.sql).toHaveBeenCalledTimes(1)
    const texto = (m.sql.mock.calls[0][0] as string[]).join('?')
    expect(texto).toMatch(/^\s*SELECT/)
    expect(texto).not.toMatch(/UPDATE|INSERT|DELETE/)
  })

  it('con el salto de BS0b2 trae también el nombre de la invitada vigente', async () => {
    m.sql.mockResolvedValueOnce([{ invitada: 'Bea Cz', claimed_by_user_id: 'stg-cz1-vig', vigente_id: 'stg-cz1-vig', vigente: 'Ana Cz', cuenta: 'Ana Cz Ficticia' }])
    expect(await nombresParaElTraspaso('stg-cz1-inv', 'stg-cz1-cta')).toEqual({ invitada: 'Bea Cz', vigente: 'Ana Cz', cuenta: 'Ana Cz Ficticia' })
  })

  it('una invitada que no existe, o ya reclamada sin vigente: null (no hay nada que preguntar)', async () => {
    m.sql.mockResolvedValueOnce([])
    expect(await nombresParaElTraspaso('stg-cz1-inv', 'stg-cz1-cta')).toBeNull()
    m.sql.mockResolvedValueOnce([{ invitada: 'Ana Cz', claimed_by_user_id: 'otra', vigente_id: null, vigente: null, cuenta: 'Bea Cz' }])
    expect(await nombresParaElTraspaso('stg-cz1-inv', 'stg-cz1-cta')).toBeNull()
  })
})

describe('EQD8.2 · el grupo propio de la cuenta', () => {
  it.each([undefined, '42P01'])('la membresía del invitado en un grupo suyo pasa sin quedar activa (%s)', async (code) => {
    const textos: string[] = []
    const antes = m.sql.getMockImplementation()!
    m.sql.mockImplementation((partes: TemplateStringsArray) => {
      if (partes.join('?').includes('UPDATE classroom_members')) textos.push(partes.join('?').replace(/\s+/g, ' '))
      return antes(partes)
    })
    if (code) m.tx.mockRejectedValue(Object.assign(new Error('x'), { code }))
    await reclamarInvitado('stg-cx1-cta', 'stg-cx1-inv', null)
    expect(textos.at(-1)).toContain("status = CASE WHEN classroom_id IN (SELECT id FROM classrooms WHERE teacher_id = ?) THEN 'removed' ELSE status END")
  })
})
