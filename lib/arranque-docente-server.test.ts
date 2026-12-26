import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, materias } = vi.hoisted(() => ({
  materias: { total: 0 },
  sqlMock: vi.fn(),
}))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { leerArranque } from './arranque-docente-server'

const consulta = (fragmento: string) =>
  sqlMock.mock.calls.map(([p]) => (p as TemplateStringsArray).join('?')).find((q) => q.includes(fragmento)) ?? ''

beforeEach(() => {
  vi.clearAllMocks()
  materias.total = 0
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    // La primera consulta del arranque: cuántas materias cuentan.
    if (q.includes('FROM teacher_programs p') && q.includes("p.status = 'active'")) return [{ total: materias.total }]
    return []
  })
})

describe('leerArranque (AE3) · «Tu arranque» y las materias sin programa', () => {
  it('el paso 1 cuenta solo materias con unidades, y no las de ejemplo ni las personales', async () => {
    await leerArranque('docente')
    const q = consulta("p.status = 'active'")
    expect(q).toContain('jsonb_array_length(p.units) > 0')
    expect(q).toContain("'personal'")
    expect(q).toContain("'ejemplo'")
  })

  it('sin materias que cuenten (solo una pendiente), el arranque sigue en el paso 0', async () => {
    materias.total = 0
    const arranque = await leerArranque('docente')
    expect(arranque.hechos.programa).toBe(false)
  })

  it('con una materia con unidades, el paso 1 queda hecho', async () => {
    materias.total = 1
    const arranque = await leerArranque('docente')
    expect(arranque.hechos.programa).toBe(true)
  })
})

describe('leerArranque (EQB20.4) · desde cuándo ve la última tarea', () => {
  const conApertura = async (opens_at: string | null) => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      if (q.includes('FROM teacher_programs p') && q.includes("p.status = 'active'")) return [{ total: 1 }]
      if (q.includes('LIMIT 1') && q.includes('c.join_code')) {
        return [{ subject_name: 'Matemática', selected_topics: [], grupo_id: 4, join_code: 'ABC234', due_at: null, opens_at }]
      }
      // Tareas armadas y mandadas: con eso el paso 3 está hecho y la lista sigue a la vista.
      if (q.includes('COUNT(*)')) return [{ total: 1 }]
      return []
    })
    return (await leerArranque('docente')).ultimaTarea
  }

  it('la consulta trae opens_at', async () => {
    await conApertura(null)
    expect(consulta('c.join_code')).toContain('a.opens_at')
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

describe('leerArranque (EQB20.4b) · una tarea cerrada no se ofrece en el mail 3', () => {
  const AHORA = new Date('2026-11-30T13:00:00Z')
  const tarea = (join_code: string, opens_at: string | null, due_at: string | null) => ({ subject_name: 'Matemática', selected_topics: [], grupo_id: 4, join_code, due_at, opens_at })
  // La base simulada: de la más nueva a la más vieja, y filtra las cerradas (contra la fecha de la corrida) sólo si la consulta lo pide.
  const ofrecida = async (filas: ReturnType<typeof tarea>[]) => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
      const q = partes.join('?')
      if (q.includes('c.join_code')) {
        const sinCerradas = q.includes('(a.due_at IS NULL OR a.due_at > ?)')
        const corte = new Date(String(valores[1]))
        return filas.filter((f) => !sinCerradas || f.due_at === null || new Date(f.due_at) > corte).slice(0, 1)
      }
      if (q.includes('COUNT(*)')) return [{ total: 1 }]
      return []
    })
    return (await leerArranque('docente', AHORA)).ultimaTarea
  }

  it('ya cerró: se ofrece la anterior que sigue abierta', async () => {
    const r = await ofrecida([tarea('CERRADA', null, '2026-11-30T12:00:00Z'), tarea('ABIERTA', null, '2026-12-05T12:00:00Z')])
    expect(r?.codigo).toBe('ABIERTA')
  })

  it('ya cerró y no hay otra: el mail sale sin tarea', async () => {
    expect(await ofrecida([tarea('CERRADA', null, '2026-11-30T12:00:00Z')])).toBeNull()
  })

  it('abierta: se ofrece', async () => {
    expect((await ofrecida([tarea('ABIERTA', null, '2026-12-05T12:00:00Z')]))?.codigo).toBe('ABIERTA')
  })

  it('programada: se ofrece', async () => {
    expect((await ofrecida([tarea('PROGRAMADA', '2026-12-07T12:00:00Z', null)]))?.codigo).toBe('PROGRAMADA')
  })
})

describe('leerArranque (EQB21.1) · un diagnóstico no se ofrece como la última tarea', () => {
  const tarea = (join_code: string, tipo: string | null) => ({ subject_name: 'Matemática', selected_topics: [], grupo_id: 4, join_code, due_at: null, opens_at: null, tipo })
  // La base simulada: de la más nueva a la más vieja, y saltea los diagnósticos sólo si la consulta lo pide.
  const ofrecida = async (filas: ReturnType<typeof tarea>[]) => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      if (q.includes('c.join_code')) {
        const sinDiagnosticos = q.includes("COALESCE(to_jsonb(q) ->> 'tipo', 'tarea') <> 'diagnostico'")
        return filas.filter((f) => !sinDiagnosticos || f.tipo !== 'diagnostico').slice(0, 1)
      }
      if (q.includes('COUNT(*)')) return [{ total: 1 }]
      return []
    })
    return (await leerArranque('docente')).ultimaTarea
  }

  it('lo último mandado fue un diagnóstico: se ofrece la tarea anterior', async () => {
    expect((await ofrecida([tarea('DIAG', 'diagnostico'), tarea('TAREA', 'tarea')]))?.codigo).toBe('TAREA')
  })

  it('sólo hay un diagnóstico: el mail sale sin tarea', async () => {
    expect(await ofrecida([tarea('DIAG', 'diagnostico')])).toBeNull()
  })

  it('sin tipo (antes de la migración) cuenta como tarea', async () => {
    expect((await ofrecida([tarea('VIEJA', null)]))?.codigo).toBe('VIEJA')
  })
})

describe('leerArranque (EQB21.1b) · el mail 3 nombra sólo a quienes recibieron la tarea', () => {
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
    sqlMock.mockImplementation(responder(solo, lista))
    return (await leerArranque('docente')).ultimaTarea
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
