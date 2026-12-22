import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn(), tiene077: vi.fn(), leerLectura: vi.fn(), leerNovedades: vi.fn(), repaso: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/valvulas-institucion', () => ({ tieneLa077: m.tiene077 }))
vi.mock('@/lib/avisos/lectura-server', () => ({ leerLectura: m.leerLectura, marcarTodoLeido: vi.fn() }))
vi.mock('@/lib/novedades-server', () => ({ leerNovedades: m.leerNovedades }))
vi.mock('@/lib/repaso-server', () => ({ repasoParaAvisar: m.repaso }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (f: unknown[]) => f }))

import { avisosDelAlumno, sugerenciasParaLaAlumna } from './avisos-alumno-server'

const consulta = (i = 0) => (m.sql.mock.calls[i][0] as string[]).join('?')
const fila = { curso_id: 3, materia_id: 8, subject_name: 'Análisis I', units: [{ topics: [{ name: 'Límites' }] }], sugerencia: { temas: [{ id: 'a', nombre: 'Límites' }] }, sugerida_el: '2026-12-20T12:00:00.000Z', docente: 'Docente Prueba' }

beforeEach(() => {
  m.sql.mockReset()
  m.tiene077.mockReset().mockResolvedValue(true)
  vi.stubEnv('MAESTRIA_INSTITUCIONES', '1')
  vi.stubEnv('MAESTRIA_INSTITUCIONES_CURSOS', '1')
})
afterEach(() => vi.unstubAllEnvs())

describe('DB2 · sugerenciasParaLaAlumna (server)', () => {
  it('filtra por el id del viewer y por sus materias personales activas en un curso abierto con docente, con LIMIT', async () => {
    m.sql.mockResolvedValueOnce([fila])
    const filas = await sugerenciasParaLaAlumna('user-1')
    expect(filas).toEqual([
      { tipo: 'sugerenciaDelCurso', cursoId: 3, materiaId: 8, materia: 'Análisis I', docente: 'Docente Prueba', sugerencia: fila.sugerencia, sugeridaEl: '2026-12-20T12:00:00.000Z', unidades: fila.units },
    ])
    const valores = m.sql.mock.calls[0].slice(1)
    expect(valores).toEqual(['user-1'])
    const q = consulta()
    expect(q).toMatch(/t\.user_id = \?/)
    expect(q).toMatch(/t\.personal = TRUE/)
    expect(q).toMatch(/t\.status = 'active'/)
    expect(q).toMatch(/c\.cerrado_el IS NULL/)
    expect(q).toMatch(/c\.docente_id IS NOT NULL/)
    expect(q).toMatch(/LIMIT \d+/)
    expect(q).toMatch(/COALESCE\(NULLIF\(TRIM\(d\.name\), ''\), 'Docente'\)/)
  })

  it('no lee nada de otras alumnas ni del consentimiento', async () => {
    m.sql.mockResolvedValueOnce([])
    await sugerenciasParaLaAlumna('user-1')
    const q = consulta()
    expect(q).not.toMatch(/compartir_con_profe/)
    expect(q).not.toMatch(/autodidacta_resultados|quiz_attempts|student_misconceptions/)
    expect(q).not.toMatch(/email/)
  })

  it('sin la 077 no consulta', async () => {
    m.tiene077.mockResolvedValue(false)
    expect(await sugerenciasParaLaAlumna('user-1')).toEqual([])
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('con la función de cursos apagada no consulta', async () => {
    vi.stubEnv('MAESTRIA_INSTITUCIONES_CURSOS', '0')
    expect(await sugerenciasParaLaAlumna('user-1')).toEqual([])
    expect(m.sql).not.toHaveBeenCalled()
    expect(m.tiene077).not.toHaveBeenCalled()
  })

  it('si la consulta falla devuelve []', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    m.sql.mockRejectedValueOnce(new Error('boom'))
    expect(await sugerenciasParaLaAlumna('user-1')).toEqual([])
  })
})

describe('DB2 · la campanita', () => {
  const preparar = () => {
    m.leerLectura.mockResolvedValue({ vistoEl: null, puedeMarcar: true })
    m.leerNovedades.mockResolvedValue([])
    m.repaso.mockResolvedValue({ cuantas: 0, practicoEnLaSemana: false })
  }

  it('la cuenta recibe el aviso de la sugerencia vigente', async () => {
    preparar()
    m.sql.mockImplementation(async (t: string[]) => (Array.isArray(t) && t.join('?').includes('cursos_institucion') ? [fila] : []))
    const { avisos } = await avisosDelAlumno('user-1', { esInvitado: false }, new Date('2026-12-21T12:00:00.000Z'))
    expect(avisos.map((a) => [a.tipo, a.href])).toEqual([['sugerenciaDelCurso', '/autodidacta/8']])
  })

  it('si la fuente falla, la campanita sigue con lo demás', async () => {
    preparar()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    m.sql.mockImplementation(async (t: string[]) => {
      if (Array.isArray(t) && t.join('?').includes('cursos_institucion')) throw new Error('boom')
      return []
    })
    await expect(avisosDelAlumno('user-1', { esInvitado: false }, new Date('2026-12-21T12:00:00.000Z'))).resolves.toMatchObject({ avisos: [] })
  })

  it('el invitado no consulta la fuente', async () => {
    m.leerLectura.mockResolvedValue({ vistoEl: null, puedeMarcar: false })
    m.leerNovedades.mockResolvedValue([])
    m.sql.mockImplementation(async () => [])
    await avisosDelAlumno('guest-1', { esInvitado: true }, new Date('2026-12-21T12:00:00.000Z'))
    expect(m.sql.mock.calls.some((c) => (Array.isArray(c[0]) ? (c[0] as string[]).join('?') : '').includes('cursos_institucion'))).toBe(false)
  })
})
