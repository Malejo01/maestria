import { beforeEach, describe, expect, it, vi } from 'vitest'

/** El lado de servidor del reparto, sobre una base simulada. Nada de IA. */
const m = vi.hoisted(() => ({
  consultas: [] as { texto: string; valores: unknown[] }[],
  responder: (_texto: string): unknown[] => [],
  tieneLa052: vi.fn(),
  tieneLa057: vi.fn(),
  crearTareaParaAlumnos: vi.fn(),
  transaccion: vi.fn(async (consultas: Promise<unknown>[]) => Promise.all(consultas)),
  grupoPropio: vi.fn(),
  leerSeguimientoDelGrupo: vi.fn(),
}))

vi.mock('@/lib/db', () => ({
  sql: Object.assign(vi.fn(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?').replace(/\s+/g, ' ').trim()
    m.consultas.push({ texto, valores })
    return m.responder(texto)
  }), { transaction: m.transaccion }),
}))
vi.mock('@/lib/respuestas-reveladas-server', () => ({ tieneLa057: m.tieneLa057 }))
vi.mock('@/lib/destinatarios-server', () => ({ tieneLa052: m.tieneLa052, crearTareaParaAlumnos: m.crearTareaParaAlumnos }))
vi.mock('@/lib/diagnostico-server', () => ({ parametrosDeGeneracion: vi.fn(async () => ({})) }))
vi.mock('@/lib/diagnostico-grupo-server', () => ({ grupoPropio: m.grupoPropio, leerSeguimientoDelGrupo: m.leerSeguimientoDelGrupo }))

import {
  aprobarPractica,
  crearReparto,
  deshacerReparto,
  guardarPracticaParaAprobar,
  leerReparto,
  liberarGeneracion,
  olvidarLa053,
  proponerDelDiagnostico,
  reservarGeneracion,
  tieneLa053,
  ultimoReparto,
} from './reparto-practica-server'
import type { PropuestaDeReparto } from './reparto-practica'
import type { ResultadoDeAlumno } from './diagnostico-alumnos'

const AHORA = new Date('2026-11-29T15:00:00Z')
const horasAtras = (h: number) => new Date(AHORA.getTime() - h * 3_600_000).toISOString()
const con = (...fragmentos: string[]) => m.consultas.filter((c) => fragmentos.every((f) => c.texto.includes(f)))

beforeEach(() => {
  vi.clearAllMocks()
  olvidarLa053()
  m.consultas = []
  m.responder = () => []
  m.tieneLa052.mockResolvedValue(true)
  m.tieneLa057.mockResolvedValue(true)
})

describe('tieneLa053 (la válvula)', () => {
  const tablas = (reparto: unknown, practicas: unknown, reserva: unknown = true) => (texto: string) =>
    texto.includes('to_regclass') ? [{ reparto, practicas, reserva }] : []

  it('sin la 052 no hay reparto, y ni pregunta por las tablas de la 053', async () => {
    m.tieneLa052.mockResolvedValue(false)
    expect(await tieneLa053()).toBe(false)
    expect(m.consultas).toHaveLength(0)
  })

  it('con la 052 pero sin una de las dos tablas: false (y vuelve a preguntar)', async () => {
    m.responder = tablas('repartos_de_practica', null)
    expect(await tieneLa053()).toBe(false)
    m.responder = tablas(null, 'reparto_practicas')
    expect(await tieneLa053()).toBe(false)
    expect(con('to_regclass')).toHaveLength(2)
  })

  it('con las dos tablas pero SIN la columna de la reserva (una 053 vieja): false', async () => {
    m.responder = tablas('repartos_de_practica', 'reparto_practicas', false)
    expect(await tieneLa053()).toBe(false)
  })

  it('pregunta todo en UNA consulta: las dos tablas y la columna generando_desde', async () => {
    m.responder = tablas('repartos_de_practica', 'reparto_practicas')
    await tieneLa053()
    const consultas = con('to_regclass')
    expect(consultas).toHaveLength(1)
    expect(consultas[0].texto).toContain('generando_desde')
  })

  it('con las dos tablas y la reserva: true, y cachea el sí', async () => {
    m.responder = tablas('repartos_de_practica', 'reparto_practicas')
    expect(await tieneLa053()).toBe(true)
    expect(await tieneLa053()).toBe(true)
    expect(con('to_regclass')).toHaveLength(1)
  })

  it('al correr la 053 sin reiniciar, el próximo intento lo nota', async () => {
    m.responder = tablas(null, null, false)
    expect(await tieneLa053()).toBe(false)
    m.responder = tablas('repartos_de_practica', 'reparto_practicas')
    expect(await tieneLa053()).toBe(true)
  })
})

describe('reservarGeneracion y liberarGeneracion', () => {
  it('gana la reserva si el UPDATE devuelve fila', async () => {
    m.responder = () => [{ id: 8 }]
    expect(await reservarGeneracion(8)).toBe(true)
    const q = con('UPDATE reparto_practicas SET generando_desde = NOW()')[0]
    expect(q.valores[0]).toBe(8)
  })

  it('solo reserva lo que no tiene cuestionario y no está reservado hace menos de 5 minutos', async () => {
    m.responder = () => [{ id: 8 }]
    await reservarGeneracion(8)
    const q = con('generando_desde = NOW()')[0]
    expect(q.texto).toContain('teacher_quiz_id IS NULL')
    expect(q.texto).toContain('generando_desde IS NULL OR generando_desde < NOW() - make_interval')
    expect(q.valores).toContain(5)
  })

  it('pierde la reserva si otro la tiene (el UPDATE no devuelve fila)', async () => {
    m.responder = () => []
    expect(await reservarGeneracion(8)).toBe(false)
  })

  it('dos a la vez: gana uno solo', async () => {
    let ganadas = 0
    m.responder = () => (++ganadas === 1 ? [{ id: 8 }] : [])
    const [a, b] = await Promise.all([reservarGeneracion(8), reservarGeneracion(8)])
    expect([a, b].sort()).toEqual([false, true])
  })

  it('liberar suelta la reserva solo de lo que todavía no tiene cuestionario', async () => {
    await liberarGeneracion(8)
    const q = con('SET generando_desde = NULL')[0]
    expect(q.valores).toEqual([8])
    expect(q.texto).toContain('teacher_quiz_id IS NULL')
  })
})

describe('proponerDelDiagnostico (docente ajeno)', () => {
  it('un grupo que no es suyo: null, sin leer el seguimiento', async () => {
    m.grupoPropio.mockResolvedValue(null)
    expect(await proponerDelDiagnostico('docente-b', 3, 12)).toBeNull()
    expect(m.grupoPropio).toHaveBeenCalledWith('docente-b', 3)
    expect(m.leerSeguimientoDelGrupo).not.toHaveBeenCalled()
  })

  it('un diagnóstico que no es del grupo: null', async () => {
    m.grupoPropio.mockResolvedValue({ unidades: [] })
    m.leerSeguimientoDelGrupo.mockResolvedValue([{ id: 99, alumnos: [] }])
    expect(await proponerDelDiagnostico('docente-a', 3, 12)).toBeNull()
  })

  it('arma la propuesta con los alumnos del diagnóstico pedido y las unidades del grupo', async () => {
    const alumno = {
      userId: 'ana',
      nombre: 'Ana',
      invitado: false,
      estado: 'completo',
      bien: 0,
      total: 2,
      fallados: ['t1'],
      temas: [{ temaId: 't1', nombre: 'Naturales', unidadId: 'u1', resultado: { temaId: 't1', nombre: 'Naturales', unidadId: 'u1', bien: 0, total: 2, estado: 'fallo' } }],
    } as unknown as ResultadoDeAlumno
    m.grupoPropio.mockResolvedValue({ unidades: [{ id: 'u1', name: 'Unidad I', topics: [] }] })
    m.leerSeguimientoDelGrupo.mockResolvedValue([{ id: 12, alumnos: [alumno] }])
    const datos = await proponerDelDiagnostico('docente-a', 3, 12)
    expect(datos?.propuesta.practicas.map((p) => [p.clave, p.alumnos.map((a) => a.userId)])).toEqual([['u1', ['ana']]])
  })
})

describe('crearReparto', () => {
  const propuesta = (practicas: unknown[]): PropuestaDeReparto => ({ practicas, sinPractica: [], noRindieron: [] }) as PropuestaDeReparto
  const practica = (unidadId: string, userIds: string[], temas = [{ id: 't1', nombre: 'Tema', alumnos: 1 }]) => ({
    clave: unidadId,
    unidadId,
    unidad: `Unidad ${unidadId}`,
    temas,
    alumnos: userIds.map((userId) => ({ userId, nombre: userId, temasFlojos: [] })),
  })

  it('guarda el reparto y UNA fila por práctica, con sus alumnos y su plan', async () => {
    m.responder = (t) => (t.startsWith('INSERT INTO repartos_de_practica') ? [{ id: 41 }] : [])
    const id = await crearReparto({ teacherId: 'docente-a', classroomId: 3, diagnosticoId: 12, propuesta: propuesta([practica('u1', ['ana', 'beto']), practica('u2', ['ana'])]) })
    expect(id).toBe(41)
    expect(con('INSERT INTO repartos_de_practica')[0].valores).toEqual(['docente-a', 3, 12])
    const filas = con('INSERT INTO reparto_practicas')
    expect(filas).toHaveLength(2)
    expect(filas[0].valores[0]).toBe(41)
    expect(filas[0].valores[4]).toEqual(['ana', 'beto'])
    expect(JSON.parse(filas[0].valores[3] as string).total).toBeGreaterThanOrEqual(5)
  })

  it('una unidad sin temas no genera fila', async () => {
    m.responder = (t) => (t.startsWith('INSERT INTO repartos_de_practica') ? [{ id: 41 }] : [])
    await crearReparto({ teacherId: 'd', classroomId: 3, diagnosticoId: 12, propuesta: propuesta([practica('u1', ['ana'], [])]) })
    expect(con('INSERT INTO reparto_practicas')).toHaveLength(0)
  })

  it('si falla al guardar una práctica, borra el reparto entero (nada a medias) y vuelve a lanzar', async () => {
    m.responder = (t) => {
      if (t.startsWith('INSERT INTO repartos_de_practica')) return [{ id: 41 }]
      if (t.startsWith('INSERT INTO reparto_practicas')) throw new Error('boom')
      return []
    }
    await expect(
      crearReparto({ teacherId: 'd', classroomId: 3, diagnosticoId: 12, propuesta: propuesta([practica('u1', ['ana'])]) }),
    ).rejects.toThrow('boom')
    expect(con('DELETE FROM repartos_de_practica')[0].valores).toEqual([41])
  })
})

describe('guardarPracticaParaAprobar', () => {
  it('deja el cuestionario SIN aprobar (pending_share), de tipo tarea y sin diagnóstico, y lo cuelga de la práctica', async () => {
    m.responder = (t) => (t.startsWith('INSERT INTO teacher_quizzes') ? [{ id: 77 }] : t.startsWith('UPDATE reparto_practicas SET teacher_quiz_id') ? [{ id: 8 }] : [])
    const plan = { unidadId: 'u1', titulo: 'Unidad I', temas: [{ id: 't1', nombre: 'Tema', preguntas: 5 }], total: 5 }
    const id = await guardarPracticaParaAprobar({
      teacherId: 'docente-a',
      practicaId: 8,
      grupo: { materiaId: 31, materia: 'Física' } as never,
      plan,
      preguntas: [{ id: 'q1' }],
    })
    expect(id).toBe(77)
    const insertar = con('INSERT INTO teacher_quizzes')[0]
    expect(insertar.texto).toContain("'pending_share'")
    expect(insertar.texto).not.toContain('diagnostico_id')
    expect(insertar.texto).not.toContain("'diagnostico'")
    expect(insertar.valores).toContain('docente-a')
    expect(insertar.valores).toContain('Práctica · Unidad I')
    const vincular = con('UPDATE reparto_practicas SET teacher_quiz_id')[0]
    expect(vincular.valores).toEqual([77, 8])
    // Al vincular suelta la reserva, y solo si nadie la llenó antes.
    expect(vincular.texto).toContain('generando_desde = NULL')
    expect(vincular.texto).toContain('teacher_quiz_id IS NULL')
    expect(vincular.texto).toContain('RETURNING id')
  })

  it('el UPDATE que vincula exige que el reparto SIGA EN PIE (deshecho_el IS NULL) además de que nadie la haya llenado', async () => {
    m.responder = (t) => (t.startsWith('INSERT INTO teacher_quizzes') ? [{ id: 77 }] : t.startsWith('UPDATE reparto_practicas SET teacher_quiz_id') ? [{ id: 8 }] : [])
    const plan = { unidadId: 'u1', titulo: 'Unidad I', temas: [{ id: 't1', nombre: 'Tema', preguntas: 5 }], total: 5 }
    await guardarPracticaParaAprobar({ teacherId: 'docente-a', practicaId: 8, grupo: { materiaId: 31, materia: 'Física' } as never, plan, preguntas: [{ id: 'q1' }] })
    const vincular = con('UPDATE reparto_practicas SET teacher_quiz_id')[0]
    expect(vincular.texto).toContain('teacher_quiz_id IS NULL')
    expect(vincular.texto).toContain('FROM repartos_de_practica r WHERE r.id = reparto_practicas.reparto_id AND r.deshecho_el IS NULL')
  })

  it('REPARTO DESHECHO EN MEDIO DE LA GENERACIÓN: no vincula, borra el cuestionario recién creado (solo si sigue pending_share) y lanza', async () => {
    // El INSERT del cuestionario ocurre; el UPDATE ya no encuentra fila porque el reparto se deshizo.
    m.responder = (t) => (t.startsWith('INSERT INTO teacher_quizzes') ? [{ id: 77 }] : [])
    const plan = { unidadId: 'u1', titulo: 'Unidad I', temas: [{ id: 't1', nombre: 'Tema', preguntas: 5 }], total: 5 }
    await expect(
      guardarPracticaParaAprobar({ teacherId: 'docente-a', practicaId: 8, grupo: { materiaId: 31, materia: 'Física' } as never, plan, preguntas: [{ id: 'q1' }] }),
    ).rejects.toThrow(/el reparto se deshizo/)
    const borrar = con('DELETE FROM teacher_quizzes')
    expect(borrar).toHaveLength(1)
    expect(borrar[0].valores).toEqual([77, 'docente-a'])
    expect(borrar[0].texto).toContain("status = 'pending_share'")
    // Y no queda la práctica atada a nada: el único UPDATE de vinculación no encontró fila.
    expect(con('UPDATE reparto_practicas SET teacher_quiz_id')).toHaveLength(1)
  })

  it('la práctica ya llena o el reparto deshecho dan el MISMO error: nunca queda un cuestionario huérfano en ninguno', async () => {
    m.responder = (t) => (t.startsWith('INSERT INTO teacher_quizzes') ? [{ id: 91 }] : [])
    const plan = { unidadId: null, titulo: 'Otros temas', temas: [{ id: 't1', nombre: 'Tema', preguntas: 5 }], total: 5 }
    await expect(
      guardarPracticaParaAprobar({ teacherId: 'docente-b', practicaId: 9, grupo: { materiaId: 31, materia: 'Física' } as never, plan, preguntas: [{ id: 'q1' }] }),
    ).rejects.toThrow()
    expect(con('DELETE FROM teacher_quizzes')[0].valores).toEqual([91, 'docente-b'])
  })

  it('si otro pedido ya la había llenado (el UPDATE no devuelve fila): borra el cuestionario recién creado y lanza', async () => {
    m.responder = (t) => (t.startsWith('INSERT INTO teacher_quizzes') ? [{ id: 77 }] : [])
    const plan = { unidadId: 'u1', titulo: 'Unidad I', temas: [{ id: 't1', nombre: 'Tema', preguntas: 5 }], total: 5 }
    await expect(
      guardarPracticaParaAprobar({ teacherId: 'docente-a', practicaId: 8, grupo: { materiaId: 31, materia: 'Física' } as never, plan, preguntas: [{ id: 'q1' }] }),
    ).rejects.toThrow()
    const borrar = con('DELETE FROM teacher_quizzes')[0]
    expect(borrar.valores).toEqual([77, 'docente-a'])
    expect(borrar.texto).toContain("status = 'pending_share'")
  })
})

describe('leerReparto y ultimoReparto', () => {
  const filaReparto = { id: 41, classroom_id: 3, diagnostico_id: 12, creado_el: horasAtras(2), deshecho_el: null }
  const filaPractica = (extra: Record<string, unknown> = {}) => ({
    id: 8,
    reparto_id: 41,
    unidad_id: 'u1',
    titulo: 'Unidad I',
    plan: { total: 5 },
    user_ids: ['ana'],
    teacher_quiz_id: null,
    assignment_id: null,
    asignada_el: null,
    ...extra,
  })
  const base = (practicas: unknown[], reparto: unknown = filaReparto) => (t: string) => {
    if (t.includes('FROM repartos_de_practica WHERE id')) return [reparto]
    if (t.includes('FROM reparto_practicas')) return practicas
    return []
  }

  it('de otro docente: null (la consulta filtra por teacher_id)', async () => {
    expect(await leerReparto('docente-b', 41, AHORA)).toBeNull()
    expect(con('FROM repartos_de_practica WHERE id')[0].valores).toEqual([41, 'docente-b'])
  })

  it('el estado de cada práctica: sin generar, por aprobar, mandada, y su Deshacer', async () => {
    m.responder = base([
      filaPractica({ id: 1 }),
      filaPractica({ id: 2, teacher_quiz_id: 50 }),
      filaPractica({ id: 3, teacher_quiz_id: 51, assignment_id: 60, asignada_el: horasAtras(2) }),
      filaPractica({ id: 4, teacher_quiz_id: 52, assignment_id: 61, asignada_el: horasAtras(30) }),
    ])
    const r = await leerReparto('docente-a', 41, AHORA)
    expect(r?.practicas.map((p) => [p.estado, p.puedeDeshacer])).toEqual([
      ['sin_generar', false],
      ['por_aprobar', false],
      ['mandada', true],
      ['mandada', false],
    ])
  })

  it('un reparto deshecho: todas retiradas y sin Deshacer', async () => {
    m.responder = base([filaPractica({ assignment_id: 60, asignada_el: horasAtras(1) })], { ...filaReparto, deshecho_el: horasAtras(0.5) })
    const r = await leerReparto('docente-a', 41, AHORA)
    expect(r?.deshechoEl).not.toBeNull()
    expect(r?.practicas[0]).toMatchObject({ estado: 'retirada', puedeDeshacer: false })
  })

  it('ultimoReparto: sin repartos en pie, null', async () => {
    expect(await ultimoReparto('docente-a', 3, 12, AHORA)).toBeNull()
    expect(con('deshecho_el IS NULL')[0].valores).toEqual(['docente-a', 3, 12])
  })
})

describe('aprobarPractica (el reparto va SOLO a los alumnos de la práctica)', () => {
  const fila = { id: 8, user_ids: ['ana', 'beto'], teacher_quiz_id: 50, assignment_id: null, classroom_id: 3 }
  function base(extra: { fila?: unknown[]; estadoQuiz?: unknown[]; miembros?: unknown[] } = {}) {
    return (t: string) => {
      if (t.includes('FROM reparto_practicas p JOIN repartos_de_practica r')) return extra.fila ?? [fila]
      if (t.includes('SELECT status FROM teacher_quizzes')) return extra.estadoQuiz ?? [{ status: 'saved' }]
      if (t.includes('FROM classroom_members')) return extra.miembros ?? [{ user_id: 'ana' }, { user_id: 'beto' }]
      return []
    }
  }

  beforeEach(() => {
    m.crearTareaParaAlumnos.mockResolvedValue({ ok: true, assignmentId: 60 })
  })

  it('la consulta filtra por reparto, docente y que no esté deshecho: de otro docente es no_es_tuyo', async () => {
    m.responder = base({ fila: [] })
    expect(await aprobarPractica('docente-b', 41, 8)).toBe('no_es_tuyo')
    const q = con('FROM reparto_practicas p JOIN repartos_de_practica r')[0]
    expect(q.valores).toEqual([8, 41, 'docente-b'])
    expect(q.texto).toContain('r.deshecho_el IS NULL')
    expect(m.crearTareaParaAlumnos).not.toHaveBeenCalled()
  })

  it('ya mandada: ya_mandada, sin duplicar', async () => {
    m.responder = base({ fila: [{ ...fila, assignment_id: 60 }] })
    expect(await aprobarPractica('docente-a', 41, 8)).toBe('ya_mandada')
    expect(m.crearTareaParaAlumnos).not.toHaveBeenCalled()
  })

  it('sin cuestionario generado: sin_generar', async () => {
    m.responder = base({ fila: [{ ...fila, teacher_quiz_id: null }] })
    expect(await aprobarPractica('docente-a', 41, 8)).toBe('sin_generar')
  })

  it('el cuestionario no es del docente: no_es_tuyo', async () => {
    m.responder = base({ estadoQuiz: [] })
    expect(await aprobarPractica('docente-a', 41, 8)).toBe('no_es_tuyo')
  })

  it('sigue sin aprobar (pending_share): sin_aprobar y no manda nada', async () => {
    m.responder = base({ estadoQuiz: [{ status: 'pending_share' }] })
    expect(await aprobarPractica('docente-a', 41, 8)).toBe('sin_aprobar')
    expect(m.crearTareaParaAlumnos).not.toHaveBeenCalled()
  })

  it.each(['draft', 'archived', '', null])('un estado que no es «saved» (%j) da sin_aprobar y no manda nada', async (status) => {
    m.responder = base({ estadoQuiz: [{ status }] })
    expect(await aprobarPractica('docente-a', 41, 8)).toBe('sin_aprobar')
    expect(m.crearTareaParaAlumnos).not.toHaveBeenCalled()
  })

  it('manda SOLO a los alumnos de la práctica que siguen en el grupo', async () => {
    m.responder = base({ miembros: [{ user_id: 'ana' }] })
    expect(await aprobarPractica('docente-a', 41, 8)).toBe('mandada')
    expect(m.crearTareaParaAlumnos).toHaveBeenCalledWith('docente-a', 3, { teacherQuizId: 50 }, [{ userId: 'ana' }])
    // La consulta de miembros pide solo los de la lista de la práctica.
    expect(con('FROM classroom_members')[0].valores).toEqual([3, ['ana', 'beto']])
  })

  it('al mandar, guarda la tarea y la hora en la práctica', async () => {
    m.responder = base()
    await aprobarPractica('docente-a', 41, 8)
    const upd = con('UPDATE reparto_practicas SET assignment_id')[0]
    expect(upd.valores).toEqual([60, 8])
    expect(upd.texto).toContain('asignada_el = NOW()')
  })

  it('se fueron todos los alumnos del grupo: sin_alumnos, no crea tarea', async () => {
    m.responder = base({ miembros: [] })
    expect(await aprobarPractica('docente-a', 41, 8)).toBe('sin_alumnos')
    expect(m.crearTareaParaAlumnos).not.toHaveBeenCalled()
  })

  it('crearTareaParaAlumnos dice yaAsignada: ya_mandada; cualquier otro motivo: no_se_pudo y no marca la práctica', async () => {
    m.responder = base()
    m.crearTareaParaAlumnos.mockResolvedValue({ ok: false, motivo: 'yaAsignada' })
    expect(await aprobarPractica('docente-a', 41, 8)).toBe('ya_mandada')
    m.crearTareaParaAlumnos.mockResolvedValue({ ok: false, motivo: 'sin052' })
    expect(await aprobarPractica('docente-a', 41, 8)).toBe('no_se_pudo')
    expect(con('UPDATE reparto_practicas SET assignment_id')).toHaveLength(0)
  })

  it('la tarea sale SIN fechas ni intentos propios (los de la docente), solo con el cuestionario', async () => {
    m.responder = base()
    await aprobarPractica('docente-a', 41, 8)
    expect(m.crearTareaParaAlumnos.mock.calls[0][2]).toEqual({ teacherQuizId: 50 })
  })
})

describe('deshacerReparto (borrar o cerrar, dentro de las 24 h)', () => {
  const repartoBase = (practicas: unknown[], deshecho: string | null = null) => (t: string) => {
    if (t.includes('FROM repartos_de_practica WHERE id')) return [{ id: 41, classroom_id: 3, diagnostico_id: 12, creado_el: horasAtras(30), deshecho_el: deshecho }]
    if (t.includes('FROM reparto_practicas')) return practicas
    if (t.startsWith('UPDATE repartos_de_practica SET deshecho_el')) return marcar ? [{ id: 41 }] : []
    if (t.includes('AS total FROM quiz_attempts')) {
      const ids = m.consultas.at(-1)!.valores[0] as number[]
      return ids.filter((id) => intentosPorTarea.has(id)).map((id) => ({ assignment_id: id, total: intentosPorTarea.get(id) }))
    }
    return []
  }
  const intentosPorTarea = new Map<number, number>()
  let marcar = true
  const practica = (extra: Record<string, unknown>) => ({
    id: 1,
    reparto_id: 41,
    unidad_id: 'u1',
    titulo: 'U',
    plan: {},
    user_ids: ['ana'],
    teacher_quiz_id: null,
    assignment_id: null,
    asignada_el: null,
    ...extra,
  })

  beforeEach(() => {
    intentosPorTarea.clear()
    marcar = true
  })

  it('de otro docente o ya deshecho: null y no toca nada', async () => {
    m.responder = () => []
    expect(await deshacerReparto('docente-b', 41, AHORA)).toBeNull()
    m.responder = repartoBase([], horasAtras(1))
    expect(await deshacerReparto('docente-a', 41, AHORA)).toBeNull()
    expect(con('UPDATE', 'DELETE')).toHaveLength(0)
    expect(m.consultas.some((c) => c.texto.startsWith('DELETE') || c.texto.startsWith('UPDATE'))).toBe(false)
  })

  it('sin intentos y en plazo: BORRA la tarea (del grupo correcto)', async () => {
    m.responder = repartoBase([practica({ id: 1, teacher_quiz_id: 50, assignment_id: 60, asignada_el: horasAtras(2) })])
    const r = await deshacerReparto('docente-a', 41, AHORA)
    expect(r).toEqual({ retiradas: 1, cerradas: 0, descartadas: 0, fueraDePlazo: 0, compartidas: 0 })
    expect(con('DELETE FROM classroom_assignments')[0].valores).toEqual([60, 3])
  })

  it('con intentos y en plazo: la CIERRA, no la borra (los intentos no quedan sueltos)', async () => {
    intentosPorTarea.set(60, 4)
    m.responder = repartoBase([practica({ id: 1, teacher_quiz_id: 50, assignment_id: 60, asignada_el: horasAtras(2) })])
    const r = await deshacerReparto('docente-a', 41, AHORA)
    expect(r).toEqual({ retiradas: 0, cerradas: 1, descartadas: 0, fueraDePlazo: 0, compartidas: 0 })
    expect(con('UPDATE classroom_assignments SET due_at = NOW()')[0].valores).toEqual([60, 3])
    expect(con('DELETE FROM classroom_assignments')).toHaveLength(0)
  })

  it('LS484 · cuenta los intentos de todas las tareas en UNA consulta, con el mismo resultado', async () => {
    intentosPorTarea.set(61, 3)
    m.responder = repartoBase([
      practica({ id: 1, teacher_quiz_id: 50, assignment_id: 60, asignada_el: horasAtras(2) }),
      practica({ id: 2, teacher_quiz_id: 51, assignment_id: 61, asignada_el: horasAtras(2) }),
      practica({ id: 3, teacher_quiz_id: 52, assignment_id: 62, asignada_el: horasAtras(2) }),
    ])
    const r = await deshacerReparto('docente-a', 41, AHORA)
    expect(r).toEqual({ retiradas: 2, cerradas: 1, descartadas: 0, fueraDePlazo: 0, compartidas: 0 })
    expect(con('AS total FROM quiz_attempts')).toHaveLength(1)
    expect(con('FROM quiz_attempts')[0].valores).toEqual([[60, 61, 62]])
  })

  it('LS491 · dos prácticas con la misma tarea (ids repetidos) dan el mismo resultado que una consulta por práctica', async () => {
    intentosPorTarea.set(60, 4)
    m.responder = repartoBase([
      practica({ id: 1, teacher_quiz_id: 50, assignment_id: 60, asignada_el: horasAtras(2) }),
      practica({ id: 2, teacher_quiz_id: 51, assignment_id: 60, asignada_el: horasAtras(2) }),
    ])
    const r = await deshacerReparto('docente-a', 41, AHORA)
    expect(r).toEqual({ retiradas: 0, cerradas: 2, descartadas: 0, fueraDePlazo: 0, compartidas: 0 })
    expect(con('AS total FROM quiz_attempts')).toHaveLength(1)
    expect(con('AS total FROM quiz_attempts')[0].texto).toContain('::int[]')
  })

  it('EQD6.2 · con alguna entrega: cierra y saca de la lista a quien no la empezó ni la entregó', async () => {
    intentosPorTarea.set(60, 1)
    m.responder = repartoBase([practica({ id: 1, teacher_quiz_id: 50, assignment_id: 60, asignada_el: horasAtras(2), user_ids: ['ana', 'beto'] })])
    await deshacerReparto('docente-a', 41, AHORA)
    const [borrado] = con('DELETE FROM classroom_assignment_alumnos')
    expect(borrado.valores).toEqual([60, ['ana', 'beto'], 3])
    expect(borrado.texto).toContain('d.user_id = ANY(')
    expect(borrado.texto).toContain('NOT EXISTS (SELECT 1 FROM quiz_attempts q WHERE q.assignment_id = d.assignment_id AND q.user_id = d.user_id)')
    expect(borrado.texto).toContain('NOT EXISTS (SELECT 1 FROM respuestas_reveladas r WHERE r.assignment_id = d.assignment_id AND r.user_id = d.user_id)')
    expect(con('UPDATE classroom_assignments SET due_at = NOW()')).toHaveLength(1)
    expect(con('DELETE FROM classroom_assignments WHERE')).toHaveLength(0)
    // El borrado y el cierre pasan juntos o no pasan.
    expect(m.transaccion).toHaveBeenCalledTimes(1)
    expect(m.transaccion.mock.calls[0][0]).toHaveLength(2)
  })

  it('EQD6.2 · sin la 057 no se nombra su tabla', async () => {
    m.tieneLa057.mockResolvedValue(false)
    intentosPorTarea.set(60, 1)
    m.responder = repartoBase([practica({ id: 1, teacher_quiz_id: 50, assignment_id: 60, asignada_el: horasAtras(2) })])
    await deshacerReparto('docente-a', 41, AHORA)
    expect(con('DELETE FROM classroom_assignment_alumnos')).toHaveLength(1)
    expect(con('respuestas_reveladas')).toHaveLength(0)
  })

  it('pasadas las 24 h: no se toca (fueraDePlazo), tenga o no intentos', async () => {
    intentosPorTarea.set(61, 2)
    m.responder = repartoBase([
      practica({ id: 1, teacher_quiz_id: 50, assignment_id: 60, asignada_el: horasAtras(25) }),
      practica({ id: 2, teacher_quiz_id: 51, assignment_id: 61, asignada_el: horasAtras(48) }),
    ])
    const r = await deshacerReparto('docente-a', 41, AHORA)
    expect(r).toEqual({ retiradas: 0, cerradas: 0, descartadas: 0, fueraDePlazo: 2, compartidas: 0 })
    expect(con('DELETE FROM classroom_assignments')).toHaveLength(0)
    expect(con('UPDATE classroom_assignments')).toHaveLength(0)
  })

  it('una práctica que nunca se mandó se descarta y su cuestionario sin aprobar se borra (solo si sigue pending_share)', async () => {
    m.responder = repartoBase([practica({ id: 1, teacher_quiz_id: 50 }), practica({ id: 2 })])
    const r = await deshacerReparto('docente-a', 41, AHORA)
    expect(r?.descartadas).toBe(2)
    const borrados = con('DELETE FROM teacher_quizzes')
    expect(borrados).toHaveLength(1)
    expect(borrados[0].valores).toEqual([50, 'docente-a'])
    expect(borrados[0].texto).toContain("status = 'pending_share'")
  })

  it('mezcla: cada práctica con lo suyo, y el reparto queda deshecho', async () => {
    intentosPorTarea.set(61, 1)
    m.responder = repartoBase([
      practica({ id: 1, assignment_id: 60, teacher_quiz_id: 50, asignada_el: horasAtras(1) }),
      practica({ id: 2, assignment_id: 61, teacher_quiz_id: 51, asignada_el: horasAtras(1) }),
      practica({ id: 3, assignment_id: 62, teacher_quiz_id: 52, asignada_el: horasAtras(40) }),
      practica({ id: 4 }),
    ])
    expect(await deshacerReparto('docente-a', 41, AHORA)).toEqual({ retiradas: 1, cerradas: 1, descartadas: 1, fueraDePlazo: 1, compartidas: 0 })
    const marca = con('UPDATE repartos_de_practica SET deshecho_el = NOW()')
    expect(marca).toHaveLength(1)
    expect(marca[0].valores).toEqual([41, 'docente-a'])
  })

  it('se marca deshecho AL PRINCIPIO (antes de retirar nada), solo si no lo estaba', async () => {
    m.responder = repartoBase([practica({ id: 1, teacher_quiz_id: 50, assignment_id: 60, asignada_el: horasAtras(2) })])
    await deshacerReparto('docente-a', 41, AHORA)
    const orden = m.consultas.map((c) => c.texto)
    const marca = orden.findIndex((t) => t.startsWith('UPDATE repartos_de_practica SET deshecho_el'))
    const retiro = orden.findIndex((t) => t.startsWith('DELETE FROM classroom_assignments'))
    expect(marca).toBeGreaterThan(-1)
    expect(marca).toBeLessThan(retiro)
    expect(orden[marca]).toContain('deshecho_el IS NULL')
    expect(orden[marca]).toContain('RETURNING id')
  })

  it('DESHACER DOS VECES (o dos a la vez): si otro ya lo marcó devuelve null y no retira nada', async () => {
    marcar = false
    m.responder = repartoBase([practica({ id: 1, teacher_quiz_id: 50, assignment_id: 60, asignada_el: horasAtras(2) })])
    const base = m.responder
    m.responder = (t) => (t.startsWith('UPDATE repartos_de_practica SET deshecho_el') ? [] : base(t))
    expect(await deshacerReparto('docente-a', 41, AHORA)).toBeNull()
    expect(con('DELETE FROM classroom_assignments')).toHaveLength(0)
    expect(con('UPDATE classroom_assignments')).toHaveLength(0)
  })

  it('ya no hay un UPDATE final: un solo UPDATE de deshecho_el en todo el deshacer', async () => {
    m.responder = repartoBase([practica({ id: 1 })])
    await deshacerReparto('docente-a', 41, AHORA)
    expect(m.consultas.filter((c) => c.texto.includes('deshecho_el = NOW()'))).toHaveLength(1)
  })
})
