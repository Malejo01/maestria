import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * AD1 · Entregar un diagnóstico que se cerró mientras se rendía, y «Aprobar»
 * / «Cerrar» sobre la base simulada.
 */
const m = vi.hoisted(() => ({
  consultas: [] as { texto: string; valores: unknown[] }[],
  responder: (_texto: string): unknown[] => [],
}))

vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?').replace(/\s+/g, ' ').trim()
    m.consultas.push({ texto, valores })
    return m.responder(texto)
  }),
}))
vi.mock('@/lib/valoraciones-server', () => ({ preguntasAEvitar: vi.fn() }))
vi.mock('@/lib/etiqueta-materia-server', () => ({ etiquetaDeMateriaDe: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({ leerInvitaciones: vi.fn(), leerMiembros: vi.fn() }))

import { MARGEN_DE_ENTREGA_MS, puedeEntregarDiagnostico } from './diagnostico-alumnos'
import { aprobarYAsignar, cerrarDiagnostico, type DiagnosticoGuardado } from './diagnostico-server'

const AHORA = new Date('2026-11-29T15:00:00Z')
const haceMin = (min: number) => new Date(AHORA.getTime() - min * 60_000)

describe('puedeEntregarDiagnostico (a)', () => {
  it('el margen es de 2 horas', () => {
    expect(MARGEN_DE_ENTREGA_MS).toBe(2 * 60 * 60 * 1000)
  })

  it('cerrado hace 30 minutos: entrega', () => {
    expect(puedeEntregarDiagnostico('vencida', haceMin(30), AHORA, 0, 1)).toBe(true)
  })

  it('cerrado hace 3 horas: no entrega', () => {
    expect(puedeEntregarDiagnostico('vencida', haceMin(180), AHORA, 0, 1)).toBe(false)
  })

  it('el borde: justo a las 2 horas entrega, un minuto después no', () => {
    expect(puedeEntregarDiagnostico('vencida', haceMin(120), AHORA, 0, 1)).toBe(true)
    expect(puedeEntregarDiagnostico('vencida', haceMin(121), AHORA, 0, 1)).toBe(false)
  })

  it('acepta la fecha como texto ISO o como Date', () => {
    expect(puedeEntregarDiagnostico('vencida', haceMin(10).toISOString(), AHORA, 0, 1)).toBe(true)
  })

  it('una fecha futura (todavía no venció) no es una entrega tardía', () => {
    expect(puedeEntregarDiagnostico('vencida', new Date(AHORA.getTime() + 60_000), AHORA, 0, 1)).toBe(false)
  })

  it('sin fecha límite: no', () => {
    expect(puedeEntregarDiagnostico('vencida', null, AHORA, 0, 1)).toBe(false)
  })

  it('con el cupo gastado no entrega, aunque esté dentro del margen', () => {
    expect(puedeEntregarDiagnostico('vencida', haceMin(30), AHORA, 1, 1)).toBe(false)
    expect(puedeEntregarDiagnostico('vencida', haceMin(30), AHORA, 3, 2)).toBe(false)
  })

  it('con intentos por debajo del cupo entrega; sin tope (null) siempre que esté en el margen', () => {
    expect(puedeEntregarDiagnostico('vencida', haceMin(30), AHORA, 1, 2)).toBe(true)
    expect(puedeEntregarDiagnostico('vencida', haceMin(30), AHORA, 50, null)).toBe(true)
    expect(puedeEntregarDiagnostico('vencida', haceMin(180), AHORA, 0, null)).toBe(false)
  })

  it('con cualquier estado que no sea vencida no hay margen (aula cerrada, sin intentos, programada, disponible)', () => {
    for (const estado of ['cerrada', 'sin_intentos', 'programada', 'disponible']) {
      expect(puedeEntregarDiagnostico(estado, haceMin(10), AHORA, 0, 1)).toBe(false)
    }
  })
})

const diagnostico = { id: 12, classroomId: 3, destinatario: null } as unknown as DiagnosticoGuardado

describe('aprobarYAsignar (c)', () => {
  const insertar = () => m.consultas.filter((c) => c.texto.startsWith('INSERT INTO classroom_assignments'))

  beforeEach(() => {
    m.consultas = []
    m.responder = (texto) => {
      if (texto.startsWith('SELECT status FROM teacher_quizzes')) return [{ status: 'saved' }]
      if (texto.startsWith('SELECT 1 FROM classroom_assignments')) return []
      if (texto.includes('COUNT(*)::int AS total')) return [{ total: 0, vencidas: 0 }]
      if (texto.startsWith('INSERT INTO classroom_assignments')) return [{ id: 99 }]
      return []
    }
  })

  it('el INSERT usa ON CONFLICT DO NOTHING RETURNING id', async () => {
    expect(await aprobarYAsignar({ teacherId: 'd', diagnostico, quizId: 5 })).toBe('asignado')
    expect(insertar()).toHaveLength(1)
    expect(insertar()[0].texto).toContain('ON CONFLICT (classroom_id, teacher_quiz_id) DO NOTHING')
    expect(insertar()[0].texto).toContain('RETURNING id')
  })

  it('dos aprobaciones seguidas no duplican: la segunda ya está asignada', async () => {
    let hecha = false
    const base = m.responder
    m.responder = (texto) => {
      if (texto.startsWith('SELECT 1 FROM classroom_assignments')) return hecha ? [{ x: 1 }] : []
      if (texto.startsWith('INSERT INTO classroom_assignments')) {
        hecha = true
        return [{ id: 99 }]
      }
      return base(texto)
    }
    expect(await aprobarYAsignar({ teacherId: 'd', diagnostico, quizId: 5 })).toBe('asignado')
    expect(await aprobarYAsignar({ teacherId: 'd', diagnostico, quizId: 5 })).toBe('ya_asignado')
    expect(insertar()).toHaveLength(1)
  })

  it('dos a la vez (las dos pasan el SELECT): el INSERT de la perdedora no devuelve fila → ya_asignado, sin error', async () => {
    let inserciones = 0
    const base = m.responder
    m.responder = (texto) => {
      if (texto.startsWith('INSERT INTO classroom_assignments')) return ++inserciones === 1 ? [{ id: 99 }] : []
      return base(texto)
    }
    const [a, b] = await Promise.all([
      aprobarYAsignar({ teacherId: 'd', diagnostico, quizId: 5 }),
      aprobarYAsignar({ teacherId: 'd', diagnostico, quizId: 5 }),
    ])
    expect([a, b].sort()).toEqual(['asignado', 'ya_asignado'])
  })

  it.each(['pending_share', 'draft', 'archived', '', null])('un estado que no es «saved» (%j) no aprueba: sin_aprobar y sin INSERT', async (status) => {
    m.responder = (texto) => (texto.startsWith('SELECT status FROM teacher_quizzes') ? [{ status }] : [])
    expect(await aprobarYAsignar({ teacherId: 'd', diagnostico, quizId: 5 })).toBe('sin_aprobar')
    expect(insertar()).toHaveLength(0)
  })

  it('un cuestionario que no es de este docente o de este diagnóstico: no_es_tuyo', async () => {
    m.responder = () => []
    expect(await aprobarYAsignar({ teacherId: 'otro', diagnostico, quizId: 5 })).toBe('no_es_tuyo')
    expect(insertar()).toHaveLength(0)
    const consulta = m.consultas[0]
    expect(consulta.valores).toEqual([5, 'otro', 12])
  })

  it('aprobado tarde en un diagnóstico cerrado (todas las hermanas vencidas): nace con fecha límite ya', async () => {
    const base = m.responder
    m.responder = (texto) => (texto.includes('COUNT(*)::int AS total') ? [{ total: 2, vencidas: 2 }] : base(texto))
    await aprobarYAsignar({ teacherId: 'd', diagnostico, quizId: 5 })
    const due = insertar()[0].valores[2]
    expect(typeof due).toBe('string')
    expect(Math.abs(Date.now() - new Date(due as string).getTime())).toBeLessThan(10_000)
  })
})

describe('cerrar con todo por aprobar (d) · comportamiento actual', () => {
  beforeEach(() => {
    m.consultas = []
  })

  // NOTA (comportamiento fijado, no necesariamente el deseado): cerrar un
  // diagnóstico cuyos cuestionarios siguen todos sin aprobar no cierra nada
  // (no hay asignaciones que vencer) y no deja marca de «cerrado». Si después
  // se aprueba uno, nace ABIERTO: «Cerrar» no se recuerda. Si se quiere que
  // un cierre sin nada asignado valga, hay que guardar el cierre en el
  // diagnóstico (hoy no hay dónde).
  it('da cerrados: 0 y no escribe nada más que el UPDATE que no encuentra filas', async () => {
    m.responder = () => []
    expect(await cerrarDiagnostico('d', diagnostico)).toBe(0)
    expect(m.consultas).toHaveLength(1)
    expect(m.consultas[0].texto).toContain('UPDATE classroom_assignments')
  })

  it('después, aprobar un cuestionario lo deja ABIERTO (sin fecha límite): el cierre no se recuerda', async () => {
    m.responder = (texto) => {
      if (texto.startsWith('SELECT status FROM teacher_quizzes')) return [{ status: 'saved' }]
      if (texto.startsWith('SELECT 1 FROM classroom_assignments')) return []
      if (texto.includes('COUNT(*)::int AS total')) return [{ total: 0, vencidas: 0 }]
      if (texto.startsWith('INSERT INTO classroom_assignments')) return [{ id: 99 }]
      return []
    }
    await cerrarDiagnostico('d', diagnostico)
    await aprobarYAsignar({ teacherId: 'd', diagnostico, quizId: 5 })
    const insertar = m.consultas.find((c) => c.texto.startsWith('INSERT INTO classroom_assignments'))!
    expect(insertar.valores[2]).toBeNull()
  })

  it('cerrar de nuevo con las asignaciones ya cerradas también da 0 (idempotente)', async () => {
    m.responder = () => []
    expect(await cerrarDiagnostico('d', diagnostico)).toBe(0)
    expect(await cerrarDiagnostico('d', diagnostico)).toBe(0)
  })

  it('cerrar con asignaciones abiertas devuelve cuántas cerró y filtra por docente, diagnóstico y grupo', async () => {
    m.responder = () => [{ id: 1 }, { id: 2 }]
    expect(await cerrarDiagnostico('docente-a', diagnostico)).toBe(2)
    expect(m.consultas[0].valores).toEqual([12, 'docente-a', 3])
  })
})
