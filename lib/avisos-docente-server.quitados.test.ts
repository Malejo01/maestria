import { describe, expect, it, vi } from 'vitest'

/** EQB36.3b · El aviso «N entregaron» no cuenta a quien ya no está en el grupo. */
vi.mock('@/lib/novedades-server', () => ({ leerNovedades: vi.fn(async () => []) }))
vi.mock('@/lib/salud-server', () => ({ alertasActuales: vi.fn(async () => []) }))
vi.mock('@/lib/referidos-server', () => ({ premiosRecientes: vi.fn(async () => []) }))
vi.mock('@/lib/pagos-server', () => ({ pagosAcreditadosDe: vi.fn(async () => []) }))
vi.mock('@/lib/avisos-guardados-server', () => ({ avisosGuardadosDe: vi.fn(async () => []) }))
vi.mock('@/lib/avisos-ay-server', () => ({ avisosDeSeguimiento: vi.fn(async () => []) }))
vi.mock('@/lib/avisos/lectura-server', () => ({
  leerLectura: vi.fn(async () => ({ vistoEl: null, puedeMarcar: false, cuentaDesde: null, leidos: new Set() })),
  marcarTodoLeido: vi.fn(),
}))

// Ana sigue en el grupo; a Beto lo quitaron. Los dos entregaron el mismo día.
const activos = ['ana']
const intentos = ['ana', 'beto']
const consultas: string[] = []
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray) => {
    const texto = strings.join('?')
    consultas.push(texto)
    if (!texto.includes('FROM quiz_attempts att')) return Promise.resolve([])
    const soloActivos = /AND EXISTS \(\s*SELECT 1 FROM classroom_members m\s+WHERE m\.classroom_id = c\.id AND m\.user_id = att\.user_id AND m\.status = 'active'/.test(texto)
    const alumnos = intentos.filter((u) => !soloActivos || activos.includes(u)).length
    return Promise.resolve([{ grupo_id: 4, grupo: '3.º B', tarea: 'Fracciones', dia: '2026-12-22', alumnos, ultimo: '2026-12-22T15:00:00Z' }])
  },
}))

import { avisosDelDocente } from './avisos-docente-server'
import { armarAvisos } from './avisos-docente'

describe('avisos del docente · entregas (EQB36.3b)', () => {
  it('con 2 entregas, una de un alumno quitado, avisa 1; sin consultas nuevas', async () => {
    const { avisos } = await avisosDelDocente('monica')
    const esperado = armarAvisos([{ tipo: 'tarea', grupoId: 4, grupo: '3.º B', tarea: 'Fracciones', dia: '2026-12-22', alumnos: 1, ultimo: '2026-12-22T15:00:00.000Z' }], { vistoEl: null, puedeMarcar: false, cuentaDesde: null, leidos: new Set() } as never)
    expect(avisos).toEqual(esperado)
    expect(consultas.filter((c) => c.includes('classroom_members'))).toHaveLength(2) // entregas y alumnos nuevos
  })
})

describe('avisos del docente · reportes (EQC15.2)', () => {
  it('no cuenta los resueltos, descartados ni los que la docente ya revisó; y no nombra columnas de la 030', async () => {
    consultas.length = 0
    await avisosDelDocente('monica')
    const q = consultas.find((c) => c.includes('FROM feedback_reports'))!.replace(/\s+/g, ' ')
    expect(q).toContain("f.status NOT IN ('resuelto', 'descartado')")
    expect(q).toContain("(to_jsonb(f) ->> 'resuelto_el') IS NULL")
    expect(q).not.toContain('f.resuelto_el')
  })
})
