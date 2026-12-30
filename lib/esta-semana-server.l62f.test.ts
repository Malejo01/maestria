import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L62 (ux71-2) · Con una tarea mandada y sin que haya entrado nadie, «Hoy» recibe el código para copiar el link de nuevo. */
const m = vi.hoisted(() => ({ sql: vi.fn(), miembros: vi.fn() }))

vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({
  leerMisAlumnos: async () => ({ alumnos: [], materias: [] }),
  leerMiembros: m.miembros,
  invitadosSinEntrarPorGrupo: async () => new Map(),
}))
vi.mock('@/lib/correcciones-server', () => ({ contarParaCorregir: async () => 0 }))
vi.mock('@/lib/cortas-revisadas-server', () => ({ contarCortasParaRevisar: async () => 0 }))
vi.mock('@/lib/rindiendo-ahora-server', () => ({ leerRindiendoAhora: async () => null }))
vi.mock('@/lib/modalidad-server', () => ({ leerModalidad: async () => 'particular' }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (filas: unknown[]) => filas }))

import { leerEstaSemana } from './esta-semana-server'

/** La consulta del link: la única que pide solo el código de la última tarea mandada. */
let consultas: string[] = []
let mandadas: { join_code: string }[] = []

beforeEach(() => {
  consultas = []
  mandadas = [{ join_code: 'ABC234' }]
  m.miembros.mockResolvedValue([])
  m.sql.mockImplementation((async (strings: TemplateStringsArray) => {
    const t = strings.join('?').replace(/\s+/g, ' ').trim()
    if (t.startsWith('SELECT c.join_code FROM classroom_assignments')) {
      consultas.push(t)
      return mandadas
    }
    return []
  }) as never)
})

describe('leerEstaSemana · el link cuando no entró nadie', () => {
  it('con una tarea mandada y sin alumnos, el código de su grupo', async () => {
    expect((await leerEstaSemana('docente')).linkSinEntradas).toBe('ABC234')
    const [t] = consultas
    expect(t).toContain("c.status = 'open'")
    expect(t).toContain("'ejemplo'")
    expect(t).toContain("<> 'diagnostico'")
    // Vencida también cuenta: el alumno igual tiene que poder entrar.
    expect(t).not.toContain('due_at')
  })
  it('el alumno de ejemplo no cuenta como que entró', async () => {
    m.miembros.mockResolvedValue([{ userId: 'demo', ejemplo: true }])
    expect((await leerEstaSemana('docente')).linkSinEntradas).toBe('ABC234')
  })
  it('sin ninguna tarea mandada, nada', async () => {
    mandadas = []
    expect((await leerEstaSemana('docente')).linkSinEntradas).toBeUndefined()
  })
  it('cuando entra el primer alumno, nada (y no se consulta)', async () => {
    m.miembros.mockResolvedValue([{ userId: 'ana', ejemplo: false, grupoId: 1 }])
    expect((await leerEstaSemana('docente')).linkSinEntradas).toBeUndefined()
    expect(consultas).toEqual([])
  })
})
