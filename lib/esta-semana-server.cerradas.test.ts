import { beforeEach, describe, expect, it, vi } from 'vitest'

/** C502 · Qué tareas cerradas se leen con la cuenta de «Las que más erraron», y qué sale de ahí. */
const m = vi.hoisted(() => ({ sql: vi.fn(), masErradas: vi.fn(), captura: vi.fn() }))

vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captura }))
vi.mock('@/lib/preguntas-de-la-tarea-server', () => ({ masErradasDeLaTarea: m.masErradas }))
vi.mock('@/lib/alumnos-docente-server', () => ({
  leerMisAlumnos: async () => ({ alumnos: [], materias: [] }),
  leerMiembros: async () => [],
  invitadosSinEntrarPorGrupo: async () => new Map(),
}))
vi.mock('@/lib/correcciones-server', () => ({ contarParaCorregir: async () => 0 }))
vi.mock('@/lib/cortas-revisadas-server', () => ({ contarCortasParaRevisar: async () => 0 }))
vi.mock('@/lib/rindiendo-ahora-server', () => ({ leerRindiendoAhora: async () => null }))
vi.mock('@/lib/modalidad-server', () => ({ leerModalidad: async () => 'curso' }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (filas: unknown[]) => filas }))

import { leerEstaSemana } from './esta-semana-server'

const tarea = (id: number, grupo: number, dia: number, extra: Record<string, unknown> = {}) => ({
  id,
  classroom_id: grupo,
  title: `Tarea ${id}`,
  grupo: `Grupo ${grupo}`,
  due_at: `2026-12-0${dia}T23:00:00.000Z`,
  cerrada: true,
  ...extra,
})
const GRUPOS = [1, 2, 3, 4, 5, 6]
let tareas: ReturnType<typeof tarea>[] = []
/** Cuántos entregaron cada tarea (ana, beto). */
let entregaron: Record<number, number> = {}

const erradas = (porLaMitad = 2, clave: string | null = '12:0') => ({
  porLaMitad,
  preguntas: [{ indice: 0, consigna: 'x', tema: 'Suma', erraron: 2, de: 2, correcta: '1', ...(clave ? { clave } : {}) }],
  repaso: { materiaId: 3 },
})

beforeEach(() => {
  vi.clearAllMocks()
  tareas = [tarea(7, 1, 8)]
  entregaron = { 7: 2 }
  m.masErradas.mockResolvedValue(erradas())
  m.sql.mockImplementation((async (strings: TemplateStringsArray) => {
    const t = strings.join('?').replace(/\s+/g, ' ')
    if (t.includes('AS cerrada')) return tareas
    if (t.includes('m.joined_at')) return GRUPOS.flatMap((g) => ['ana', 'beto'].map((u) => ({ classroom_id: g, user_id: u, joined_at: null })))
    if (t.includes('SELECT DISTINCT att.assignment_id, att.user_id FROM quiz_attempts att WHERE att.assignment_id = ANY(')) {
      return Object.entries(entregaron).flatMap(([id, n]) => ['ana', 'beto'].slice(0, n).map((u) => ({ assignment_id: Number(id), user_id: u })))
    }
    return []
  }) as never)
})

const leer = () => leerEstaSemana('docente', null, { conCerradas: true })

describe('C502 · leerEstaSemana · cerradas', () => {
  it('sin pedirlas (el mail de los lunes) no se lee ninguna ni salen', async () => {
    const r = await leerEstaSemana('docente')
    expect(m.masErradas).not.toHaveBeenCalled()
    expect(r.cerradas).toBeUndefined()
  })

  it('la tarea cerrada con erradas sale con lo que hace falta para el repaso', async () => {
    const r = await leer()
    expect(m.masErradas).toHaveBeenCalledWith('docente', 1, 7)
    expect(r.cerradas).toEqual([
      { id: 7, grupoId: 1, titulo: 'Tarea 7', grupo: 'Grupo 1', modalidad: 'curso', venceEl: '2026-12-08T23:00:00.000Z', porLaMitad: 2, repaso: { materiaId: 3, claves: ['12:0'], temas: ['Suma'] } },
    ])
  })

  it('sin erradas, sin materia o sin claves no sale nada', async () => {
    for (const respuesta of [erradas(0), { ...erradas(), repaso: null }, erradas(2, null), null]) {
      m.masErradas.mockResolvedValue(respuesta)
      expect((await leer()).cerradas).toBeUndefined()
    }
  })

  it('no lee las abiertas, las retiradas ni las que no hizo más de un alumno', async () => {
    tareas = [tarea(7, 1, 8, { cerrada: false }), tarea(8, 2, 8, { retirada: true }), tarea(9, 3, 8)]
    entregaron = { 7: 2, 8: 2, 9: 1 }
    expect((await leer()).cerradas).toBeUndefined()
    expect(m.masErradas).not.toHaveBeenCalled()
  })

  it('lee una tarea por grupo (la que cerró último) y a lo sumo 5 grupos', async () => {
    tareas = [tarea(1, 1, 3), tarea(2, 1, 8), ...[2, 3, 4, 5, 6].map((g) => tarea(g + 10, g, 8 - (g - 1)))]
    entregaron = Object.fromEntries(tareas.map((t) => [t.id, 2]))
    await leer()
    expect(m.masErradas.mock.calls.map((c) => c[2])).toEqual([2, 12, 13, 14, 15])
  })

  it('si la lectura de una falla, las demás salen igual y se avisa', async () => {
    tareas = [tarea(7, 1, 8), tarea(8, 2, 7)]
    entregaron = { 7: 2, 8: 2 }
    m.masErradas.mockRejectedValueOnce(new Error('x'))
    const r = await leer()
    expect(r.cerradas?.map((c) => c.id)).toEqual([8])
    expect(m.captura).toHaveBeenCalled()
  })

  it('C506 · si no terminan en 1,5 s, «Esta semana» sale igual, sin cerradas, y se avisa', async () => {
    vi.useFakeTimers()
    try {
      m.masErradas.mockReturnValue(new Promise(() => {}))
      let r: Awaited<ReturnType<typeof leer>> | undefined
      void leer().then((x) => (r = x))
      await vi.advanceTimersByTimeAsync(1499)
      expect(r).toBeUndefined()
      await vi.advanceTimersByTimeAsync(1)
      expect(r).toBeDefined()
      expect(r!.cerradas).toBeUndefined()
      expect(r!.resumen).toBeDefined()
      expect(m.captura).toHaveBeenCalledOnce()
      expect(m.captura.mock.calls[0][1]).toEqual({ endpoint: 'lib/esta-semana-server', operation: 'cerradas-tope' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('C506 · si terminan a tiempo, no queda reloj ni aviso', async () => {
    vi.useFakeTimers()
    try {
      expect((await leer()).cerradas).toHaveLength(1)
      expect(vi.getTimerCount()).toBe(0)
      expect(m.captura).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })
})
