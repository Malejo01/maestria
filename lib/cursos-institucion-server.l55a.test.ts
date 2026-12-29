/**
 * L55 · C668 — Sumarse al curso con el rol vacío deja la cuenta como ALUMNO con la bienvenida hecha, en la misma
 * sentencia que la suma: si la suma no pasa, el rol no se toca; quien ya tiene rol no cambia.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn(), materiaDe: vi.fn(), crear: vi.fn(), programa: vi.fn() }))
vi.mock('./db', () => ({ sql: Object.assign(m.sql, { transaction: vi.fn() }) }))
vi.mock('./materia-del-programa-server', () => ({ materiaDelProgramaDe: m.materiaDe, crearMateriaDelPrograma: m.crear }))
vi.mock('./programas-compartidos-server', () => ({ obtenerPrograma: m.programa }))

import { olvidarLa076, quedaComoAlumnaPorSuCurso, sumarse } from './cursos-institucion-server'
import { nuevoTokenDeInvitacion } from './instituciones'

const token = nuevoTokenDeInvitacion()
const curso = { id: 4, nombre: 'Análisis I', docente_id: 'doc-1', programa_compartido_id: 5, institucion: 'Instituto Demo', docente: 'Ana Docente' }
const textos = () => m.sql.mock.calls.map((c) => (c[0] as TemplateStringsArray).join('?'))

beforeEach(() => {
  vi.clearAllMocks()
  olvidarLa076()
  m.materiaDe.mockResolvedValue(70)
  m.programa.mockResolvedValue({ id: 5, nombre: 'Análisis I' })
  m.sql.mockImplementation(async (partes: TemplateStringsArray) => {
    const t = partes.join('?')
    if (t.includes("to_regclass('cursos_institucion')")) return [{ tabla: 'cursos_institucion', columna: 1 }]
    if (t.includes('FROM cursos_institucion c')) return [curso]
    if (t.includes('UPDATE teacher_programs t')) return [{ id: 70 }]
    return []
  })
})

describe('C668 · sumarse con el rol vacío', () => {
  it('la misma sentencia que suma deja ALUMNO con la bienvenida hecha, solo si el rol está vacío y la suma pasó', async () => {
    expect(await sumarse('alu-1', 'demo', token)).toMatchObject({ ok: true, yaEstaba: false })
    const escrituras = textos().filter((t) => t.includes('UPDATE'))
    expect(escrituras).toHaveLength(1)
    const [t] = escrituras
    expect(t).toContain('WITH sumada AS')
    expect(t).toMatch(/UPDATE users\s+SET role = 'ALUMNO', is_onboarded = TRUE/)
    // La condición del rol va en el UPDATE de users: un DOCENTE (o quien ya es alumno) no se toca.
    expect(t).toMatch(/UPDATE users[\s\S]*AND role IS NULL[\s\S]*EXISTS \(SELECT 1 FROM sumada\)/)
  })

  it('«ya estás en este curso»: la misma sentencia también alcanza a quien ya tenía la materia en el curso', async () => {
    m.sql.mockImplementation(async (partes: TemplateStringsArray) => {
      const t = partes.join('?')
      if (t.includes("to_regclass('cursos_institucion')")) return [{ tabla: 'cursos_institucion', columna: 1 }]
      if (t.includes('FROM cursos_institucion c')) return [curso]
      if (t.includes('SELECT curso_id FROM teacher_programs')) return [{ curso_id: 4 }]
      return []
    })
    expect(await sumarse('alu-1', 'demo', token)).toMatchObject({ ok: true, yaEstaba: true })
    const [t] = textos().filter((x) => x.includes('UPDATE users'))
    expect(t).toMatch(/role IS NULL[\s\S]*OR EXISTS \(SELECT 1 FROM teacher_programs y WHERE y\.id = \? AND y\.user_id = \? AND y\.curso_id = \?\)/)
  })
})

describe('C668 · entra sin pasar por el link, sin rol', () => {
  it('una sola sentencia: solo sin rol, y solo con una materia suya, personal y de un curso', async () => {
    await quedaComoAlumnaPorSuCurso('alu-1')
    const [t] = textos()
    expect(textos()).toHaveLength(1)
    expect(t).toMatch(/UPDATE users\s+SET role = 'ALUMNO', is_onboarded = TRUE/)
    expect(t).toMatch(/AND role IS NULL[\s\S]*EXISTS \(SELECT 1 FROM teacher_programs t WHERE t\.user_id = \? AND t\.personal = TRUE AND t\.curso_id IS NOT NULL\)/)
    expect(m.sql.mock.calls[0].slice(1)).toEqual(['alu-1', 'alu-1'])
  })
})
