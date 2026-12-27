import { DEJA_AFUERA_LOS_DIAGNOSTICOS, textoDeConsulta } from '@/tests/ayudas/texto-de-consulta'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const captureRouteFailure = vi.hoisted(() => vi.fn())
const leerModalidad = vi.hoisted(() => vi.fn(async (): Promise<string | null> => null))
const { sqlMock, leerMisAlumnos, leerMiembros, invitadosSinEntrarPorGrupo } = vi.hoisted(() => ({
  invitadosSinEntrarPorGrupo: vi.fn(),
  sqlMock: vi.fn(async () => [] as unknown[]),
  leerMisAlumnos: vi.fn(),
  leerMiembros: vi.fn(),
}))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))
vi.mock('@/lib/modalidad-server', () => ({ leerModalidad }))
vi.mock('@/lib/alumnos-docente-server', () => ({ leerMisAlumnos, leerMiembros, invitadosSinEntrarPorGrupo }))

import { leerEstaSemana } from './esta-semana-server'

const FISICA = { id: 2, nombre: 'Física' }
const MATE = { id: 1, nombre: 'Matemática' }

const alumno = (userId: string | null, nombre: string, materias: { id: number; nombre: string }[]) => ({
  clave: userId ? `alumno-${userId}` : 'invitacion-0',
  userId,
  nombre,
  materias,
  temaMasFlojo: null,
})

function listado(alumnos: ReturnType<typeof alumno>[], pendientes: number[]) {
  return {
    alumnos,
    materias: [MATE, FISICA].map((m) => ({ ...m, nivel: null, grado: null, pendiente: pendientes.includes(m.id) })),
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  leerMiembros.mockResolvedValue([])
  invitadosSinEntrarPorGrupo.mockResolvedValue(new Map())
})

describe('leerEstaSemana (AE3) · programaPendiente', () => {
  it('sin ninguna materia pendiente: null', async () => {
    leerMisAlumnos.mockResolvedValue(listado([alumno('ana', 'Ana', [MATE, FISICA])], []))
    expect((await leerEstaSemana('docente')).programaPendiente).toBeNull()
  })

  it('con una materia pendiente de un alumno: su id y nombre', async () => {
    leerMisAlumnos.mockResolvedValue(listado([alumno('ana', 'Ana', [MATE, FISICA])], [2]))
    expect((await leerEstaSemana('docente')).programaPendiente).toEqual({ materiaId: 2, nombre: 'Física' })
  })

  it('una materia pendiente que ningún alumno tiene no dispara el aviso', async () => {
    leerMisAlumnos.mockResolvedValue(listado([alumno('ana', 'Ana', [MATE])], [2]))
    expect((await leerEstaSemana('docente')).programaPendiente).toBeNull()
  })

  it('un alumno de ejemplo no la dispara; uno real después de él, sí', async () => {
    leerMiembros.mockResolvedValue([{ userId: 'ejemplo1', ejemplo: true }])
    leerMisAlumnos.mockResolvedValue(listado([alumno('ejemplo1', 'Alumna de ejemplo', [FISICA])], [2]))
    expect((await leerEstaSemana('docente')).programaPendiente).toBeNull()

    leerMisAlumnos.mockResolvedValue(
      listado([alumno('ejemplo1', 'Alumna de ejemplo', [FISICA]), alumno('juan', 'Juan', [FISICA])], [2]),
    )
    expect((await leerEstaSemana('docente')).programaPendiente).toEqual({ materiaId: 2, nombre: 'Física' })
  })

  it('una invitación sin userId (alumno que todavía no entró) cuenta', async () => {
    leerMisAlumnos.mockResolvedValue(listado([alumno(null, 'Juan', [FISICA])], [2]))
    expect((await leerEstaSemana('docente')).programaPendiente).toEqual({ materiaId: 2, nombre: 'Física' })
  })

  it('sin alumnos: null, y el resto del resultado sigue', async () => {
    leerMisAlumnos.mockResolvedValue(listado([], [2]))
    const r = await leerEstaSemana('docente')
    expect(r.programaPendiente).toBeNull()
    expect(r.ultimaTarea).toBeNull()
    expect(r.resumen).toBeDefined()
  })
})

describe('leerEstaSemana (AE4) · exámenes cercanos', () => {
  // 29/11/2026, mediodía en Argentina: hoy = 2026-11-29.
  const examen = (materia: { id: number; nombre: string }, tipo: 'mesa' | 'ingreso' | null, fecha: string | null) => ({
    materiaId: materia.id,
    materia: materia.nombre,
    preparacion: { tipo, otro: '', fecha },
  })
  const conExamenes = (userId: string | null, nombre: string, examenes: ReturnType<typeof examen>[]) => ({
    ...alumno(userId, nombre, [MATE, FISICA]),
    examenes,
  })

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-29T15:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('sin exámenes: lista vacía', async () => {
    leerMisAlumnos.mockResolvedValue(listado([alumno('ana', 'Ana', [MATE])], []))
    expect((await leerEstaSemana('docente')).examenes).toEqual([])
  })

  it('un examen a 9 días: la frase con la materia y los días', async () => {
    leerMisAlumnos.mockResolvedValue(
      listado([conExamenes('juan', 'Juan Pérez', [examen(FISICA, 'mesa', '2026-12-08')])], []),
    )
    const { examenes } = await leerEstaSemana('docente')
    expect(examenes).toHaveLength(1)
    expect(examenes[0].dias).toBe(9)
    expect(examenes[0].frase).toContain('A Juan le quedan 9 días para la mesa de Física')
  })

  it('solo entran fechas dentro de los 14 días (hoy sí; 15 días, pasadas y sin fecha, no)', async () => {
    leerMisAlumnos.mockResolvedValue(
      listado(
        [
          conExamenes('a', 'Ana', [examen(MATE, 'mesa', '2026-11-29')]),
          conExamenes('b', 'Beto', [examen(MATE, 'mesa', '2026-12-13')]),
          conExamenes('c', 'Cami', [examen(MATE, 'mesa', '2026-12-14')]),
          conExamenes('d', 'Dani', [examen(MATE, 'mesa', '2026-11-20')]),
          conExamenes('e', 'Eli', [examen(MATE, 'mesa', null)]),
        ],
        [],
      ),
    )
    const { examenes } = await leerEstaSemana('docente')
    expect(examenes.map((e) => e.dias)).toEqual([0, 14])
  })

  it('el más cercano primero, y como máximo 3', async () => {
    leerMisAlumnos.mockResolvedValue(
      listado(
        [
          conExamenes('a', 'Ana', [examen(MATE, 'mesa', '2026-12-10')]),
          conExamenes('b', 'Beto', [examen(MATE, 'mesa', '2026-12-01')]),
          conExamenes('c', 'Cami', [examen(MATE, 'mesa', '2026-12-05')]),
          conExamenes('d', 'Dani', [examen(MATE, 'mesa', '2026-12-12')]),
          conExamenes('e', 'Eli', [examen(MATE, 'mesa', '2026-12-03')]),
        ],
        [],
      ),
    )
    const { examenes } = await leerEstaSemana('docente')
    expect(examenes.map((e) => e.dias)).toEqual([2, 4, 6])
    expect(examenes[0].frase).toContain('Beto')
  })

  it('AY1 · el dato del resumen del lunes no se recorta a 3 y viene por clave estable del alumno', async () => {
    leerMisAlumnos.mockResolvedValue(
      listado(
        ['a', 'b', 'c', 'd', 'e'].map((id, i) => conExamenes(id, `Alumno ${id}`, [examen(MATE, 'mesa', `2026-12-0${i + 1}`)])),
        [],
      ),
    )
    const r = await leerEstaSemana('docente')
    expect(r.examenes).toHaveLength(3)
    expect(r.examenesDeLaSemana).toHaveLength(5)
    expect(new Set(r.examenesDeLaSemana?.map((e) => e.alumnoClave)).size).toBe(5)
    // La clave de la fila del resumen es la misma que la del examen.
    const claves = new Set(r.resumen.filas.map((f) => f.alumnoClave))
    for (const e of r.examenesDeLaSemana ?? []) expect(claves.has(e.alumnoClave)).toBe(true)
  })

  it('los alumnos de ejemplo no cuentan', async () => {
    leerMiembros.mockResolvedValue([{ userId: 'ejemplo1', ejemplo: true }])
    leerMisAlumnos.mockResolvedValue(
      listado(
        [
          conExamenes('ejemplo1', 'Alumna de ejemplo', [examen(FISICA, 'mesa', '2026-12-01')]),
          conExamenes('juan', 'Juan', [examen(FISICA, 'mesa', '2026-12-08')]),
        ],
        [],
      ),
    )
    const { examenes } = await leerEstaSemana('docente')
    expect(examenes).toHaveLength(1)
    expect(examenes[0].frase).toContain('Juan')
  })

  it('dos materias: cada frase nombra SU materia, y dos grupos con fecha cuentan como dos exámenes', async () => {
    leerMisAlumnos.mockResolvedValue(
      listado(
        [
          conExamenes('ana', 'Ana', [
            examen(FISICA, 'mesa', '2026-12-08'),
            examen(MATE, 'ingreso', '2026-12-02'),
          ]),
        ],
        [],
      ),
    )
    const { examenes } = await leerEstaSemana('docente')
    expect(examenes).toHaveLength(2)
    expect(examenes[0].frase).toContain('el ingreso de Matemática')
    expect(examenes[0].frase).not.toContain('Física')
    expect(examenes[1].frase).toContain('la mesa de Física')
    expect(examenes[1].frase).not.toContain('Matemática')
  })

  it('un examen sin tipo (solo la fecha de la ficha) dice «el examen de <materia>»', async () => {
    leerMisAlumnos.mockResolvedValue(listado([conExamenes('ana', 'Ana', [examen(FISICA, null, '2026-12-08')])], []))
    expect((await leerEstaSemana('docente')).examenes[0].frase).toContain('el examen de Física')
  })

  it('un examen sin materia (varios grupos y ficha sin dato): «A Juan le quedan 9 días para el examen», una sola frase', async () => {
    leerMisAlumnos.mockResolvedValue(
      listado([conExamenes('juan', 'Juan Pérez', [{ materiaId: 0, materia: '', preparacion: { tipo: null, otro: '', fecha: '2026-12-08' } }])], []),
    )
    const { examenes } = await leerEstaSemana('docente')
    expect(examenes).toHaveLength(1)
    expect(examenes[0].frase).toBe('A Juan le quedan 9 días para el examen.')
    expect(examenes[0].frase).not.toContain('Física')
    expect(examenes[0].frase).not.toContain('Matemática')
  })

  it('un examen sin materia pero con tipo dice «para la mesa»', async () => {
    leerMisAlumnos.mockResolvedValue(
      listado([conExamenes('juan', 'Juan', [{ materiaId: 0, materia: '', preparacion: { tipo: 'mesa', otro: '', fecha: '2026-12-08' } }])], []),
    )
    expect((await leerEstaSemana('docente')).examenes[0].frase).toBe('A Juan le quedan 9 días para la mesa.')
  })

  it('el examen sin materia, hoy y mañana, y fuera de los 14 días', async () => {
    const sinMateria = (fecha: string) => [{ materiaId: 0, materia: '', preparacion: { tipo: null, otro: '', fecha } }]
    leerMisAlumnos.mockResolvedValue(listado([conExamenes('a', 'Ana', sinMateria('2026-11-29'))], []))
    expect((await leerEstaSemana('docente')).examenes[0].frase).toBe('Ana rinde hoy el examen.')
    leerMisAlumnos.mockResolvedValue(listado([conExamenes('a', 'Ana', sinMateria('2026-11-30'))], []))
    expect((await leerEstaSemana('docente')).examenes[0].frase).toBe('Ana rinde mañana el examen.')
    leerMisAlumnos.mockResolvedValue(listado([conExamenes('a', 'Ana', sinMateria('2026-12-20'))], []))
    expect((await leerEstaSemana('docente')).examenes).toEqual([])
  })

  it('cada examen trae su clave: alumno, materia y fecha', async () => {
    leerMisAlumnos.mockResolvedValue(
      listado([conExamenes('ana', 'Ana', [examen(FISICA, 'mesa', '2026-12-08'), examen(MATE, 'ingreso', '2026-12-02')])], []),
    )
    const { examenes } = await leerEstaSemana('docente')
    expect(examenes.map((e) => e.clave)).toEqual(['alumno-ana-1-2026-12-02', 'alumno-ana-2-2026-12-08'])
    expect(new Set(examenes.map((e) => e.clave)).size).toBe(2)
  })

  it('una invitación sin userId cuenta', async () => {
    leerMisAlumnos.mockResolvedValue(listado([conExamenes(null, 'Juan', [examen(FISICA, 'mesa', '2026-12-08')])], []))
    expect((await leerEstaSemana('docente')).examenes).toHaveLength(1)
  })
})

describe('leerEstaSemana — el diagnóstico no cuenta como práctica (AG)', () => {
  it('la consulta de intentos de la semana excluye los de un cuestionario de tipo diagnóstico', async () => {
    leerMisAlumnos.mockResolvedValue(listado([alumno('ana', 'Ana', [MATE])], []))
    await leerEstaSemana('docente')
    const consultas = (sqlMock.mock.calls as unknown as [TemplateStringsArray, ...unknown[]][]).map(([partes, ...valores]) => textoDeConsulta(partes, valores))
    const deIntentos = consultas.find((q) => q.includes('FROM quiz_attempts'))
    expect(deIntentos).toBeTruthy()
    expect(deIntentos).toMatch(DEJA_AFUERA_LOS_DIAGNOSTICOS)
  })

  it('no descarta los intentos sin tarea (assignment_id NULL): LEFT JOIN y COALESCE a «tarea»', async () => {
    leerMisAlumnos.mockResolvedValue(listado([alumno('ana', 'Ana', [MATE])], []))
    await leerEstaSemana('docente')
    const consultas = (sqlMock.mock.calls as unknown as [TemplateStringsArray, ...unknown[]][]).map(([partes, ...valores]) => textoDeConsulta(partes, valores))
    const deIntentos = consultas.find((q) => q.includes('FROM quiz_attempts')) ?? ''
    expect(deIntentos).toMatch(/LEFT JOIN classroom_assignments/)
    expect(deIntentos).toMatch(/LEFT JOIN teacher_quizzes/)
    expect(deIntentos).toMatch(DEJA_AFUERA_LOS_DIAGNOSTICOS)
  })
})


describe('leerEstaSemana (AT2) · cursos', () => {
  const deCurso = (userId: string, nombre: string, grupoId: number, particular = false) => ({
    ...alumno(userId, nombre, [MATE]),
    pertenencias: [{ grupoId, grupo: '3.º B', materia: 'Matemática', particular }],
  })
  const miembro = (userId: string, nombre: string, grupoId: number) => ({ userId, nombre, grupoId, ejemplo: false })

  function responder({ tareas, entregas }: { tareas: unknown[]; entregas: unknown[] }) {
    sqlMock.mockImplementation((async (strings: TemplateStringsArray) => {
      const texto = strings.join('?')
      if (texto.includes('ANY(') && texto.includes('classroom_id')) return tareas
      if (texto.includes('DISTINCT att.assignment_id')) return entregas
      return []
    }) as never)
  }

  it('una fila por curso con la última tarea del grupo: quién entregó y quién no, invitados incluidos', async () => {
    leerMisAlumnos.mockResolvedValue(listado([deCurso('a', 'Ana', 4), deCurso('b', 'Beto', 4), deCurso('c', 'Cami', 4)], []))
    leerMiembros.mockResolvedValue([miembro('a', 'Ana', 4), miembro('b', 'Beto', 4), miembro('c', 'Cami', 4)])
    invitadosSinEntrarPorGrupo.mockResolvedValue(new Map([[4, [{ id: 1, nombre: 'Dani' }]]]))
    responder({
      tareas: [{ id: 7, grupo_id: 4, title: 'Fracciones', subject_name: 'Matemática', selected_topics: ['Fracciones'], join_code: 'ABC234', due_at: null }],
      entregas: [{ assignment_id: 7, user_id: 'a' }, { assignment_id: 7, user_id: 'b' }],
    })
    const { cursos } = await leerEstaSemana('docente')
    expect(cursos).toHaveLength(1)
    expect(cursos?.[0]).toMatchObject({ grupoId: 4, nombre: '3.º B', entregaron: 2, noEntregaron: 2, faltan: ['Cami', 'Dani'] })
    expect(cursos?.[0].tarea).toMatchObject({ id: 7, titulo: 'Fracciones', codigo: 'ABC234' })
    // Reusa los miembros ya leídos y entrega = intento de la tarea, sin ventana de fechas (como `submitted_count`).
    expect(invitadosSinEntrarPorGrupo).toHaveBeenCalledWith('docente', { miembros: expect.any(Array) })
  })

  it('una tarea para algunos alumnos (052) no es la del curso: se pasa a la anterior', async () => {
    leerMisAlumnos.mockResolvedValue(listado([deCurso('a', 'Ana', 4)], []))
    leerMiembros.mockResolvedValue([miembro('a', 'Ana', 4)])
    responder({
      tareas: [
        { id: 9, grupo_id: 4, title: 'Sólo para Ana', subject_name: 'Matemática', selected_topics: [], join_code: 'ABC234', due_at: null, solo_user_id: 'a' },
        { id: 7, grupo_id: 4, title: 'Fracciones', subject_name: 'Matemática', selected_topics: [], join_code: 'ABC234', due_at: null },
      ],
      entregas: [],
    })
    const { cursos } = await leerEstaSemana('docente')
    expect(cursos?.[0].tarea?.id).toBe(7)
  })

  it('un curso sin tarea a la vista igual tiene su fila, sin números', async () => {
    leerMisAlumnos.mockResolvedValue(listado([deCurso('a', 'Ana', 4)], []))
    leerMiembros.mockResolvedValue([miembro('a', 'Ana', 4)])
    responder({ tareas: [], entregas: [] })
    const { cursos } = await leerEstaSemana('docente')
    expect(cursos?.[0]).toMatchObject({ grupoId: 4, tarea: null, entregaron: 0, noEntregaron: 0 })
  })

  it('con sólo alumnos particulares no hay cursos', async () => {
    leerMisAlumnos.mockResolvedValue(listado([deCurso('a', 'Ana', 4, true)], []))
    responder({ tareas: [], entregas: [] })
    expect((await leerEstaSemana('docente')).cursos).toEqual([])
  })

  it('si falla la lectura de cursos, la semana sigue funcionando', async () => {
    leerMisAlumnos.mockResolvedValue(listado([deCurso('a', 'Ana', 4)], []))
    sqlMock.mockImplementation((async (strings: TemplateStringsArray) => {
      if (strings.join('?').includes('ANY(') && strings.join('?').includes('classroom_id')) throw new Error('boom')
      return []
    }) as never)
    const lectura = await leerEstaSemana('docente')
    expect(lectura.cursos).toEqual([])
    expect(lectura.resumen.total).toBe(1)
    expect(captureRouteFailure).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ operation: 'cursos' }))
  })
})

describe('leerEstaSemana (BM2a) · respuestas largas para corregir', () => {
  const conEnsayos = (n: number) =>
    sqlMock.mockImplementation((async (strings: TemplateStringsArray) => {
      const texto = strings.join('?')
      if (texto.includes('correcciones_ensayo')) return [{ n }]
      return []
    }) as never)

  it('cuenta con COUNT(*) los mismos pendientes que lista «Corregir respuestas»', async () => {
    leerMisAlumnos.mockResolvedValue(listado([], []))
    conEnsayos(3)
    expect((await leerEstaSemana('docente')).paraCorregir).toBe(3)
  })

  it('sin ninguna: 0', async () => {
    leerMisAlumnos.mockResolvedValue(listado([], []))
    conEnsayos(0)
    expect((await leerEstaSemana('docente')).paraCorregir).toBe(0)
  })

  it('si la lectura falla, «Hoy» sigue como antes (0), sin romper', async () => {
    leerMisAlumnos.mockResolvedValue(listado([], []))
    sqlMock.mockImplementation((async (strings: TemplateStringsArray) => {
      if (strings.join('?').includes('correcciones_ensayo')) throw new Error('boom')
      return []
    }) as never)
    expect((await leerEstaSemana('docente')).paraCorregir).toBe(0)
    expect(captureRouteFailure).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ operation: 'contarParaCorregir' }))
  })

  it('LS318b: si lo que falta es la tabla (42P01, migración sin correr), no avisa a Sentry', async () => {
    leerMisAlumnos.mockResolvedValue(listado([], []))
    sqlMock.mockImplementation((async (strings: TemplateStringsArray) => {
      if (strings.join('?').includes('correcciones_ensayo')) throw Object.assign(new Error('relation does not exist'), { code: '42P01' })
      return []
    }) as never)
    expect((await leerEstaSemana('docente')).paraCorregir).toBe(0)
    expect(captureRouteFailure).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ operation: 'contarParaCorregir' }))
  })
})

describe('leerEstaSemana (EQB20.4) · desde cuándo ve la última tarea', () => {
  const conApertura = async (opens_at: string | null) => {
    leerMisAlumnos.mockResolvedValue(listado([alumno('ana', 'Ana', [MATE])], []))
    sqlMock.mockImplementation((async (strings: TemplateStringsArray) => {
      const texto = strings.join('?')
      if (texto.includes('LIMIT 1') && texto.includes('c.join_code')) {
        return [{ tarea_id: 7, subject_name: 'Matemática', selected_topics: [], grupo_id: 4, join_code: 'ABC234', due_at: null, opens_at }]
      }
      return []
    }) as never)
    return (await leerEstaSemana('docente')).ultimaTarea
  }

  it('la consulta trae opens_at y no descarta las programadas', async () => {
    await conApertura(null)
    const consultas = (sqlMock.mock.calls as unknown as [TemplateStringsArray][]).map((c) => c[0].join('?'))
    const deLaUltima = consultas.find((q) => q.includes('c.join_code') && q.includes('LIMIT 1')) ?? ''
    expect(deLaUltima).toContain('a.opens_at')
    expect(deLaUltima).not.toContain('a.opens_at <=')
  })

  it('con apertura futura', async () => {
    expect((await conApertura('2999-03-01T12:00:00+00:00'))?.desde).toBe('2999-03-01T12:00:00.000Z')
  })

  it('con apertura pasada', async () => {
    expect((await conApertura('2020-03-01T12:00:00+00:00'))?.desde).toBe('2020-03-01T12:00:00.000Z')
  })

  it('sin apertura', async () => {
    expect((await conApertura(null))?.desde).toBeNull()
  })
})

describe('leerEstaSemana (EQB20.4b) · una tarea cerrada no se ofrece para recordar', () => {
  const PASADO = '2020-03-01T12:00:00+00:00'
  const FUTURO = '2999-03-01T12:00:00+00:00'
  const tarea = (join_code: string, opens_at: string | null, due_at: string | null) => ({ tarea_id: 7, subject_name: 'Matemática', selected_topics: [], grupo_id: 4, join_code, due_at, opens_at })
  // La base simulada: de la más nueva a la más vieja, y filtra las cerradas sólo si la consulta lo pide.
  const ofrecida = async (filas: ReturnType<typeof tarea>[]) => {
    leerMisAlumnos.mockResolvedValue(listado([alumno('ana', 'Ana', [MATE])], []))
    sqlMock.mockImplementation((async (strings: TemplateStringsArray) => {
      const texto = strings.join('?')
      if (!texto.includes('c.join_code') || !texto.includes('LIMIT 1')) return []
      const sinCerradas = texto.includes('(a.due_at IS NULL OR a.due_at > NOW())')
      return filas.filter((f) => !sinCerradas || f.due_at === null || new Date(f.due_at) > new Date()).slice(0, 1)
    }) as never)
    return (await leerEstaSemana('docente')).ultimaTarea
  }

  it('ya cerró: se ofrece la anterior que sigue abierta', async () => {
    expect((await ofrecida([tarea('CERRADA', null, PASADO), tarea('ABIERTA', null, FUTURO)]))?.codigo).toBe('ABIERTA')
  })

  it('ya cerró y no hay otra: no hay recordatorio', async () => {
    expect(await ofrecida([tarea('CERRADA', null, PASADO)])).toBeNull()
  })

  it('abierta (con plazo por delante o sin plazo): se ofrece', async () => {
    expect((await ofrecida([tarea('ABIERTA', PASADO, FUTURO)]))?.codigo).toBe('ABIERTA')
    expect((await ofrecida([tarea('SINPLAZO', null, null)]))?.codigo).toBe('SINPLAZO')
  })

  it('programada: se ofrece', async () => {
    expect((await ofrecida([tarea('PROGRAMADA', FUTURO, null)]))?.codigo).toBe('PROGRAMADA')
  })
})

describe('leerEstaSemana (EQB21.1) · un diagnóstico no se ofrece para recordar', () => {
  const tarea = (join_code: string, tipo: string | null) => ({ tarea_id: 7, subject_name: 'Matemática', selected_topics: [], grupo_id: 4, join_code, due_at: null, opens_at: null, tipo })
  // La base simulada: de la más nueva a la más vieja, y saltea los diagnósticos sólo si la consulta lo pide.
  const ofrecida = async (filas: ReturnType<typeof tarea>[]) => {
    leerMisAlumnos.mockResolvedValue(listado([alumno('ana', 'Ana', [MATE])], []))
    sqlMock.mockImplementation((async (strings: TemplateStringsArray) => {
      const texto = strings.join('?')
      if (!texto.includes('c.join_code') || !texto.includes('LIMIT 1')) return []
      const sinDiagnosticos = texto.includes("COALESCE(to_jsonb(q) ->> 'tipo', 'tarea') <> 'diagnostico'")
      return filas.filter((f) => !sinDiagnosticos || f.tipo !== 'diagnostico').slice(0, 1)
    }) as never)
    return (await leerEstaSemana('docente')).ultimaTarea
  }

  it('lo último mandado fue un diagnóstico: se recuerda la tarea anterior', async () => {
    expect((await ofrecida([tarea('DIAG', 'diagnostico'), tarea('TAREA', 'tarea')]))?.codigo).toBe('TAREA')
  })

  it('sólo hay un diagnóstico: no hay recordatorio', async () => {
    expect(await ofrecida([tarea('DIAG', 'diagnostico')])).toBeNull()
  })

  it('sin tipo (antes de la migración) cuenta como tarea', async () => {
    expect((await ofrecida([tarea('VIEJA', null)]))?.codigo).toBe('VIEJA')
  })
})

describe('leerEstaSemana (EQB21.1b) · el recordatorio nombra sólo a quienes recibieron la tarea', () => {
  const MIEMBROS = [
    { user_id: 'ana', display_name: 'Ana' },
    { user_id: 'beto', display_name: 'Beto' },
    { user_id: 'cami', display_name: 'Cami' },
  ]
  const base = { tarea_id: 7, subject_name: 'Matemática', selected_topics: [], grupo_id: 4, join_code: 'ABC234', due_at: null, opens_at: null }
  // La base simulada: `solo_*` sólo vienen si la consulta de la última tarea los pide.
  const responder = (solo: Record<string, unknown>, lista: (string | number)[]) => async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('c.join_code')) return [{ ...base, ...(q.includes("->> 'solo_user_id'") && q.includes("->> 'solo_invitacion_id'") ? solo : {}) }]
    if (q.includes('to_regclass')) return [{ tabla: 'classroom_assignment_alumnos', marca: true }]
    if (q.includes('LEFT JOIN classroom_assignment_alumnos')) return lista.map((x) => ({ assignment_id: 7, user_id: typeof x === 'string' ? x : null, invitation_id: typeof x === 'number' ? x : null }))
    if (q.includes('FROM classroom_members m')) return MIEMBROS
    if (q.includes('COUNT(*)::int AS total')) return [{ total: 1 }]
    return []
  }
  const ultima = async (solo: Record<string, unknown>, lista: (string | number)[]) => {
    leerMisAlumnos.mockResolvedValue(listado([alumno('ana', 'Ana', [MATE])], []))
    sqlMock.mockImplementation(responder(solo, lista) as never)
    return (await leerEstaSemana('docente')).ultimaTarea
  }

  const nombres = (r: { alumnos: { nombre: string }[] } | null) => r?.alumnos.map((a) => a.nombre)

  it('para un solo alumno: sólo él', async () => {
    expect(nombres(await ultima({ solo_user_id: 'beto' }, []))).toEqual(['Beto'])
  })

  it('para una invitación sin usar: ningún nombre', async () => {
    expect(nombres(await ultima({ solo_invitacion_id: '3' }, []))).toEqual([])
  })

  it('para una lista: sólo los de la lista', async () => {
    expect(nombres(await ultima({}, ['ana', 'cami']))).toEqual(['Ana', 'Cami'])
  })

  it('para una lista con una invitación sin usar: no se nombra a uno solo', async () => {
    expect(nombres(await ultima({}, ['ana', 3]))).toEqual([])
  })

  it('del grupo: todos', async () => {
    expect(nombres(await ultima({}, []))).toEqual(['Ana', 'Beto', 'Cami'])
  })
})

describe('leerEstaSemana (EQB27.3) · en curso, las invitaciones cuentan en su curso', () => {
  const invitada = (i: number, nombre: string) => ({
    ...alumno(null, nombre, [MATE]),
    clave: `invitacion-${i}`,
    pendiente: { invitacionId: i, codigo: 'ABC234' },
    pertenencias: [{ grupoId: 7, grupo: '3.º A', materia: 'Matemática', particular: true }],
  })

  beforeEach(() => {
    leerMisAlumnos.mockResolvedValue(listado([invitada(1, 'Ana'), invitada(2, 'Bruno')], []))
    invitadosSinEntrarPorGrupo.mockResolvedValue(new Map([[7, [{ id: 1, nombre: 'Ana' }, { id: 2, nombre: 'Bruno' }]]]))
  })

  const conModalidad = async (modalidad: string) => {
    leerModalidad.mockResolvedValue(modalidad)
    return leerEstaSemana('docente')
  }

  it('curso: ninguna es particular y el curso aparece', async () => {
    const r = await conModalidad('curso')
    expect(r.resumen.filas.map((f) => f.soloParticular)).toEqual([false, false])
    expect(r.cursos?.map((c) => c.grupoId)).toEqual([7])
  })

  it('EQD5.1: con las dos modalidades, las que sumó siguen siendo particulares', async () => {
    leerModalidad.mockResolvedValue('curso')
    const r = await leerEstaSemana('docente', 'ambos')
    expect(r.resumen.filas.map((f) => f.soloParticular)).toEqual([true, true])
    expect(r.cursos).toEqual([])
  })

  it('particular: como antes', async () => {
    const r = await conModalidad('particular')
    expect(r.resumen.filas.map((f) => f.soloParticular)).toEqual([true, true])
    expect(r.cursos).toEqual([])
  })
})

describe('leerEstaSemana (EQB39.1) · «N de M entregaron» cuenta activos más invitaciones sin usar', () => {
  it('la particular con 2 alumnos y 1 invitada: 1 de 3, leyendo las invitaciones una sola vez', async () => {
    leerMisAlumnos.mockResolvedValue(listado([alumno('ana', 'Ana', [MATE]), alumno('beto', 'Beto', [MATE])], []))
    invitadosSinEntrarPorGrupo.mockResolvedValue(new Map([[4, [{ id: 9, nombre: 'Lucía' }]]]))
    sqlMock.mockImplementation((async (strings: TemplateStringsArray) => {
      const texto = strings.join('?')
      if (texto.includes('tq.title')) return [{ id: 7, classroom_id: 4, title: 'del grupo', cerrada: false }]
      if (texto.includes('SELECT m.classroom_id, m.user_id')) return [{ classroom_id: 4, user_id: 'ana' }, { classroom_id: 4, user_id: 'beto' }]
      if (texto.includes('DISTINCT att.assignment_id')) return [{ assignment_id: 7, user_id: 'ana' }]
      return []
    }) as never)

    const { entregasPorTarea } = await leerEstaSemana('monica')

    expect(entregasPorTarea).toMatchObject([{ id: 7, entregaron: 1, de: 3 }])
    expect(invitadosSinEntrarPorGrupo).toHaveBeenCalledTimes(1)
  })
})

describe('leerEstaSemana (EQC8.2) · vencidas sin entregar', () => {
  it('sale de las mismas tres lecturas; sin la docente probando su grupo', async () => {
    leerMisAlumnos.mockResolvedValue(listado([alumno('ana', 'Ana', [MATE])], []))
    const venceEl = new Date(Date.now() - 2 * 86_400_000).toISOString()
    sqlMock.mockImplementation((async (strings: TemplateStringsArray) => {
      const texto = strings.join('?')
      if (texto.includes('AS cerrada')) return [{ id: 7, classroom_id: 4, title: 'Fracciones', cerrada: true, due_at: venceEl }]
      if (texto.includes('m.joined_at')) return ['ana', 'beto', 'docente'].map((user_id) => ({ classroom_id: 4, user_id, joined_at: '2026-01-01T00:00:00Z' }))
      if (texto.includes('DISTINCT att.assignment_id')) return [{ assignment_id: 7, user_id: 'ana' }]
      return []
    }) as never)
    expect((await leerEstaSemana('docente')).vencidas).toEqual([{ id: 7, grupoId: 4, titulo: 'Fracciones', venceEl, faltan: 1 }])
    const consultas = (sqlMock.mock.calls as unknown as [TemplateStringsArray][]).map((c) => c[0].join('?'))
    expect(consultas.filter((q) => q.includes('AS cerrada') || q.includes('m.joined_at'))).toHaveLength(2)
  })
})

describe('leerEstaSemana (EQC8.2) · lo que la docente retiró y ella misma', () => {
  const venceEl = new Date(Date.now() - 2 * 86_400_000).toISOString()
  const responder = (retirada: boolean, sinLa053 = false) =>
    sqlMock.mockImplementation((async (strings: TemplateStringsArray) => {
      const texto = strings.join('?')
      if (texto.includes('AS cerrada')) {
        if (texto.includes('deshecho_el') && sinLa053) throw Object.assign(new Error('relation "repartos_de_practica" does not exist'), { code: '42P01' })
        return [{ id: 7, classroom_id: 4, title: 'Fracciones', cerrada: true, due_at: venceEl, ...(sinLa053 ? {} : { retirada }) }]
      }
      if (texto.includes('m.joined_at')) return ['ana', 'docente'].map((user_id) => ({ classroom_id: 4, user_id, joined_at: '2026-01-01T00:00:00Z' }))
      if (texto.includes('DISTINCT att.assignment_id')) return [{ assignment_id: 7, user_id: 'docente' }]
      return []
    }) as never)

  beforeEach(() => leerMisAlumnos.mockResolvedValue(listado([alumno('ana', 'Ana', [MATE])], [])))

  it('una práctica retirada con «Deshacer» no se avisa como vencida', async () => {
    responder(true)
    expect((await leerEstaSemana('docente')).vencidas).toBeUndefined()
    const consulta = (sqlMock.mock.calls as unknown as [TemplateStringsArray][]).map((c) => c[0].join('?')).find((q) => q.includes('AS retirada'))
    expect(consulta).toContain('r.deshecho_el')
  })

  it('sin las tablas del reparto, se lee como antes', async () => {
    responder(false, true)
    expect((await leerEstaSemana('docente')).vencidas?.[0].faltan).toBe(1)
  })

  it('la docente probando su grupo no cuenta en «X de N»', async () => {
    responder(false)
    expect((await leerEstaSemana('docente')).entregasPorTarea).toEqual([])
  })
})

describe('leerEstaSemana (EQC8.2) · el cierre del deshacer y el «X de N»', () => {
  const venceEl = new Date(Date.now() - 2 * 86_400_000).toISOString()
  beforeEach(() => {
    sqlMock.mockImplementation((async (strings: TemplateStringsArray) => {
      const texto = strings.join('?')
      if (texto.includes('AS cerrada')) return [{ id: 7, classroom_id: 4, title: 'Fracciones', cerrada: true, due_at: venceEl }]
      if (texto.includes('m.joined_at'))
        return [{ classroom_id: 4, user_id: 'ana', joined_at: '2026-01-01T00:00:00Z' }, { classroom_id: 4, user_id: 'beto', joined_at: new Date().toISOString() }]
      if (texto.includes('DISTINCT att.assignment_id')) return [{ assignment_id: 7, user_id: 'ana' }]
      return []
    }) as never)
    leerMisAlumnos.mockResolvedValue(listado([alumno('ana', 'Ana', [MATE])], []))
  })

  it('solo es «retirada» si la cerró el deshacer, no cualquier práctica de un reparto deshecho', async () => {
    await leerEstaSemana('docente')
    const consulta = (sqlMock.mock.calls as unknown as [TemplateStringsArray][]).map((c) => c[0].join('?')).find((q) => q.includes('AS retirada'))
    expect(consulta).toContain("a.due_at >= r.deshecho_el AND a.due_at <= r.deshecho_el + INTERVAL '5 minutes'")
  })

  it('«entregaron X de N» no cuenta a quien entró después del vencimiento', async () => {
    expect((await leerEstaSemana('docente')).entregasPorTarea).toMatchObject([{ id: 7, entregaron: 1, de: 1 }])
  })
})

describe('leerEstaSemana (EQB40.2) · una tarea para elegidos que quedó sin filas no es del grupo', () => {
  it('la consulta trae la marca y no suma a los alumnos ni a las invitadas', async () => {
    leerMisAlumnos.mockResolvedValue(listado([alumno('ana', 'Ana', [MATE])], []))
    invitadosSinEntrarPorGrupo.mockResolvedValue(new Map([[4, [{ id: 9, nombre: 'Lucía' }]]]))
    sqlMock.mockImplementation((async (strings: TemplateStringsArray) => {
      const texto = strings.join('?')
      // La marca llega sólo si la consulta la pide.
      if (texto.includes('tq.title')) return [{ id: 7, classroom_id: 4, title: 'elegidos', cerrada: false, ...(texto.includes('AS para_varios') ? { para_varios: 'true' } : {}) }]
      if (texto.includes('SELECT m.classroom_id, m.user_id')) return [{ classroom_id: 4, user_id: 'ana' }]
      if (texto.includes('DISTINCT att.assignment_id')) return [{ assignment_id: 7, user_id: 'ana' }]
      return []
    }) as never)

    expect((await leerEstaSemana('monica')).entregasPorTarea).toEqual([])
  })
})
