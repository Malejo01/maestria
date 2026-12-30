import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS314 · P6 de LS309: «Hoy» lee los miembros una sola vez y su cola corre junta. La salida no cambia:
 * este escenario (nadie practicó, hay última tarea, un curso, algo para corregir y cortas por revisar) la fija.
 */
const m = vi.hoisted(() => ({
  sql: vi.fn(),
  leerMisAlumnos: vi.fn(),
  leerMiembros: vi.fn(),
  invitados: vi.fn(),
  paraCorregir: vi.fn(),
  cortas: vi.fn(),
  captura: vi.fn(),
}))

vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captura }))
vi.mock('@/lib/alumnos-docente-server', () => ({
  leerMisAlumnos: m.leerMisAlumnos,
  leerMiembros: m.leerMiembros,
  invitadosSinEntrarPorGrupo: m.invitados,
}))
vi.mock('@/lib/correcciones-server', () => ({ contarParaCorregir: m.paraCorregir }))
vi.mock('@/lib/cortas-revisadas-server', () => ({ contarCortasParaRevisar: m.cortas }))
vi.mock('@/lib/rindiendo-ahora-server', () => ({ leerRindiendoAhora: async () => null }))
vi.mock('@/lib/modalidad-server', () => ({ leerModalidad: async () => null }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (filas: unknown[]) => filas }))

import { leerEstaSemana } from './esta-semana-server'

const MATE = { id: 1, nombre: 'Matemática' }
const alumnos = ['a', 'b'].map((u) => ({
  clave: `alumno-${u}`,
  userId: u,
  nombre: u === 'a' ? 'Ana' : 'Beto',
  materias: [MATE],
  temaMasFlojo: null,
  pertenencias: [{ grupoId: 4, grupo: '3.º B', materia: 'Matemática', particular: false }],
}))
const miembros = alumnos.map((a) => ({ userId: a.userId, nombre: a.nombre, grupoId: 4, ejemplo: false }))

function baseDeDatos(texto: string): unknown[] {
  if (texto.includes('ORDER BY a.created_at DESC, a.id DESC LIMIT 1') || (texto.includes('LIMIT 1') && texto.includes('c.join_code'))) {
    return [{ tarea_id: 7, subject_name: 'Matemática', selected_topics: ['Fracciones'], grupo_id: 4, join_code: 'ABC234', due_at: null }]
  }
  if (texto.includes('m.display_name')) return [{ user_id: 'a', display_name: 'Ana' }, { user_id: 'b', display_name: 'Beto' }]
  if (texto.includes('ANY(') && texto.includes('classroom_id')) {
    return [{ id: 7, grupo_id: 4, title: 'Fracciones', subject_name: 'Matemática', selected_topics: ['Fracciones'], join_code: 'ABC234', due_at: null }]
  }
  if (texto.includes('DISTINCT att.assignment_id')) return [{ assignment_id: 7, user_id: 'a' }]
  return []
}

beforeEach(() => {
  vi.clearAllMocks()
  m.sql.mockImplementation((async (strings: TemplateStringsArray) => baseDeDatos(strings.join('?').replace(/\s+/g, ' '))) as never)
  m.leerMisAlumnos.mockResolvedValue({ alumnos, materias: [{ ...MATE, nivel: null, grado: null, pendiente: false }] })
  m.leerMiembros.mockResolvedValue(miembros)
  m.invitados.mockResolvedValue(new Map([[4, [{ id: 1, nombre: 'Dani' }]]]))
  m.paraCorregir.mockResolvedValue(3)
  m.cortas.mockResolvedValue(2)
})

describe('LS314 · leerEstaSemana: la salida', () => {
  it('nadie practicó: última tarea con sus alumnos, cursos, y los dos conteos', async () => {
    const r = await leerEstaSemana('docente')
    expect(r.resumen.nadie).toBe(true)
    expect(r.ultimaTarea).toEqual({
      materia: 'Matemática',
      temas: ['Fracciones'],
      codigo: 'ABC234',
      asignacionId: expect.any(Number),
      hasta: null,
      desde: null,
      alumnos: [{ nombre: 'Ana' }, { nombre: 'Beto' }],
    })
    expect(r.paraCorregir).toBe(3)
    expect(r.cortasParaRevisar).toBe(2)
    expect(r.cursos).toHaveLength(1)
    expect(r.cursos?.[0]).toMatchObject({ grupoId: 4, nombre: '3.º B', entregaron: 1, noEntregaron: 2, faltan: ['Beto', 'Dani'] })
    expect(r.programaPendiente).toBeNull()
    expect(r.examenes).toEqual([])
  })

  it('si los conteos fallan, valen 0 y el resto sigue igual', async () => {
    m.paraCorregir.mockRejectedValue(new Error('x'))
    m.cortas.mockRejectedValue(new Error('y'))
    const r = await leerEstaSemana('docente')
    expect(r.paraCorregir).toBe(0)
    expect(r.cortasParaRevisar).toBe(0)
    expect(r.ultimaTarea?.alumnos).toHaveLength(2)
    expect(r.cursos).toHaveLength(1)
  })

  it('si falla la lectura de los nombres, falla «Hoy» como antes (no se traga)', async () => {
    m.sql.mockImplementation((async (strings: TemplateStringsArray) => {
      const t = strings.join('?').replace(/\s+/g, ' ')
      if (t.includes('m.display_name')) throw new Error('base caída')
      return baseDeDatos(t)
    }) as never)
    await expect(leerEstaSemana('docente')).rejects.toThrow('base caída')
  })
})

describe('LS314 · P6: una sola lectura de miembros, y la cola junta', () => {
  it('lee los miembros una vez y se los pasa a leerMisAlumnos', async () => {
    await leerEstaSemana('docente')
    expect(m.leerMiembros).toHaveBeenCalledTimes(1)
    const tercero = m.leerMisAlumnos.mock.calls[0][2] as { miembros?: unknown } | undefined
    expect(await tercero?.miembros).toEqual(miembros)
  })

  it('los conteos, los nombres y los cursos se piden sin esperarse entre sí', async () => {
    const soltar: Array<() => void> = []
    const colgado = () => new Promise<number>((r) => soltar.push(() => r(1)))
    m.paraCorregir.mockImplementation(colgado)
    m.cortas.mockImplementation(colgado)
    const pedido = leerEstaSemana('docente')
    // Con el primer conteo todavía sin responder, ya se pidió el otro.
    await vi.waitFor(() => {
      expect(m.paraCorregir).toHaveBeenCalledTimes(1)
      expect(m.cortas).toHaveBeenCalledTimes(1)
      expect(m.invitados).toHaveBeenCalledTimes(1)
    })
    soltar.forEach((s) => s())
    expect((await pedido).paraCorregir).toBe(1)
  })
})

describe('EQB7.1 · los invitados de los cursos se piden junto con las tareas, con la misma salida', () => {
  it('piden los invitados antes de que vuelva la lectura de tareas del curso, y la salida es la misma', async () => {
    const referencia = await leerEstaSemana('docente')
    m.invitados.mockClear()
    let soltar: () => void = () => {}
    const colgada = new Promise<void>((r) => { soltar = r })
    m.sql.mockImplementation((async (strings: TemplateStringsArray) => {
      const t = strings.join('?').replace(/\s+/g, ' ')
      // La lectura de tareas de los cursos (la única con `ANY(` sobre classroom_id y `c.join_code`) queda colgada.
      if (t.includes('a.classroom_id = ANY(')) await colgada
      return baseDeDatos(t)
    }) as never)
    const pedido = leerEstaSemana('docente')
    await vi.waitFor(() => expect(m.invitados).toHaveBeenCalledTimes(1))
    soltar()
    expect(await pedido).toEqual(referencia)
  })
})
