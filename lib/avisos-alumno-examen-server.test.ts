import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn(), leerLectura: vi.fn(), leerNovedades: vi.fn(), repaso: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/avisos/lectura-server', () => ({ leerLectura: m.leerLectura, marcarTodoLeido: vi.fn() }))
vi.mock('@/lib/novedades-server', () => ({ leerNovedades: m.leerNovedades }))
vi.mock('@/lib/repaso-server', () => ({ repasoParaAvisar: m.repaso }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (f: unknown[]) => f }))

import { avisosDelAlumno, examenesCercanos } from './avisos-alumno-server'

beforeEach(() => m.sql.mockReset())

describe('BY4 · examenesCercanos (server)', () => {
  it('filtra por el id del viewer, solo personales activas con fecha', async () => {
    m.sql.mockResolvedValueOnce([{ id: 4, subject_name: 'Física', fecha_examen: '2026-12-01' }])
    const filas = await examenesCercanos('user-1')
    expect(filas).toEqual([{ tipo: 'examenCerca', materiaId: 4, materia: 'Física', fechaExamen: '2026-12-01' }])
    const [textos, ...valores] = m.sql.mock.calls[0] as [string[], ...unknown[]]
    const consulta = textos.join('?')
    expect(valores).toEqual(['user-1'])
    expect(consulta).toMatch(/user_id = \?/)
    expect(consulta).toMatch(/personal = TRUE/)
    expect(consulta).toMatch(/status = 'active'/)
    expect(consulta).toMatch(/fecha_examen IS NOT NULL/)
  })

  it('la válvula: sin la 040 la campanita sigue andando, sin este tipo', async () => {
    const falta = Object.assign(new Error('column "personal" does not exist'), { code: '42703' })
    m.sql.mockImplementation(async (textos: string[]) => {
      if (Array.isArray(textos) && textos.join('?').includes('fecha_examen')) throw falta
      return []
    })
    m.leerLectura.mockResolvedValue({ vistoEl: null, puedeMarcar: true })
    m.leerNovedades.mockResolvedValue([])
    m.repaso.mockResolvedValue({ cuantas: 0, practicoEnLaSemana: false })
    await expect(avisosDelAlumno('user-1', { esInvitado: false }, new Date('2026-11-22T18:00:00.000Z'))).resolves.toMatchObject({ avisos: [] })
  })

  it('un invitado no consulta las materias personales', async () => {
    m.sql.mockImplementation(async () => [])
    m.leerLectura.mockResolvedValue({ vistoEl: null, puedeMarcar: false })
    m.leerNovedades.mockResolvedValue([])
    await avisosDelAlumno('guest-1', { esInvitado: true }, new Date('2026-11-22T18:00:00.000Z'))
    expect(m.sql.mock.calls.some((c) => (Array.isArray(c[0]) ? (c[0] as string[]).join('?') : '').includes('fecha_examen'))).toBe(false)
  })
})
