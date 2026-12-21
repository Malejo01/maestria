import { beforeEach, describe, expect, it, vi } from 'vitest'

/** CX1 · El traspaso del invitado a la cuenta, movido de la ruta del claim sin cambiar. Datos ficticios. */
const m = vi.hoisted(() => ({ sql: vi.fn(), orden: [] as string[], traspasar: vi.fn(), racha: vi.fn(), contexto: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/destinatario-server', () => ({ traspasarDeInvitadoACuenta: m.traspasar }))
vi.mock('@/lib/racha-server', () => ({ pasarRachaDeInvitado: m.racha }))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: m.contexto }))

import { nombresParaElTraspaso, reclamarInvitado } from './reclamar-invitado-server'

let lectura: unknown[] = []
beforeEach(() => {
  vi.clearAllMocks()
  m.orden.length = 0
  lectura = [{ id: 'stg-cx1-inv', claimed_by_user_id: null }]
  m.sql.mockImplementation(async (partes: TemplateStringsArray) => {
    const texto = partes.join('?')
    const clave = ['LEFT JOIN users s', 'UPDATE quiz_attempts', 'UPDATE student_misconceptions', 'DELETE FROM classroom_members', 'UPDATE classroom_members', 'UPDATE ai_usage_log', 'UPDATE users SET claimed_by_user_id'].find((c) => texto.includes(c))
    if (clave) m.orden.push(clave)
    if (clave === 'LEFT JOIN users s') return lectura
    return clave === 'UPDATE quiz_attempts' ? [{ id: 1 }, { id: 2 }] : []
  })
  m.traspasar.mockImplementation(async () => void m.orden.push('traspasar'))
  m.racha.mockImplementation(async () => void m.orden.push('racha'))
  m.contexto.mockImplementation(async () => void m.orden.push('contexto'))
})

describe('reclamarInvitado (CX1)', () => {
  it('las sentencias salen en el mismo orden que en la ruta del claim', async () => {
    const r = await reclamarInvitado('stg-cx1-cta', 'stg-cx1-inv', 'Ana')
    expect(r).toEqual({ claimed: true, movedAttempts: 2, movedMemberships: 0 })
    expect(m.orden).toEqual([
      'LEFT JOIN users s',
      'UPDATE quiz_attempts',
      'UPDATE student_misconceptions',
      'racha',
      'DELETE FROM classroom_members',
      'UPDATE classroom_members',
      'UPDATE ai_usage_log',
      'traspasar',
      'UPDATE users SET claimed_by_user_id',
      'contexto',
    ])
    expect(m.traspasar).toHaveBeenCalledWith('stg-cx1-inv', 'stg-cx1-cta')
    expect(m.contexto).toHaveBeenCalledWith('stg-cx1-cta')
  })

  it('un invitado ya reclamado da ya_reclamado y no mueve nada', async () => {
    lectura = [{ id: 'stg-cx1-inv', claimed_by_user_id: 'otra', sucesor_id: null }]
    expect(await reclamarInvitado('stg-cx1-cta', 'stg-cx1-inv', null)).toEqual({ claimed: false, reason: 'ya_reclamado' })
    expect(m.orden).toEqual(['LEFT JOIN users s'])
    expect(m.traspasar).not.toHaveBeenCalled()
  })

  it('un invitado que no existe tampoco mueve nada', async () => {
    lectura = []
    expect(await reclamarInvitado('stg-cx1-cta', 'stg-cx1-inv', null)).toEqual({ claimed: false, reason: 'ya_reclamado' })
    expect(m.traspasar).not.toHaveBeenCalled()
  })

  it('BS0b2: un invitado unido a otro vigente sigue UN solo salto, y traspasa lo del vigente', async () => {
    lectura = [{ id: 'stg-cx1-inv', claimed_by_user_id: 'stg-cx1-viejo', sucesor_id: 'stg-cx1-viejo' }]
    await reclamarInvitado('stg-cx1-cta', 'stg-cx1-inv', null)
    expect(m.traspasar).toHaveBeenCalledTimes(1)
    expect(m.traspasar).toHaveBeenCalledWith('stg-cx1-viejo', 'stg-cx1-cta')
    expect(m.orden.filter((o) => o === 'LEFT JOIN users s')).toHaveLength(1)
  })

  it('si el traspaso de las materias falla, lanza y el invitado no queda reclamado', async () => {
    m.traspasar.mockRejectedValueOnce(new Error('caída'))
    await expect(reclamarInvitado('stg-cx1-cta', 'stg-cx1-inv', null)).rejects.toThrow('caída')
    expect(m.orden).not.toContain('UPDATE users SET claimed_by_user_id')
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
