import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ getViewer: vi.fn(), getTeacherViewer: vi.fn(), plan: vi.fn(), disponibles: vi.fn(), mia: vi.fn(), estados: vi.fn(), cursos: vi.fn(), semana: vi.fn(), tareas: vi.fn(), sql: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/tareas-del-docente-server', () => ({ leerTareasDelDocente: m.tareas }))
vi.mock('@/lib/esta-semana-server', () => ({ leerEstaSemana: m.semana }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.getViewer, getTeacherViewer: m.getTeacherViewer }))
vi.mock('@/lib/plan-del-panel-server', () => ({ planDelPanel: m.plan }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles, sugerenciasDeMisCursos: m.estados, cursosDeLaDocente: m.cursos, cursosCerradosDeLaDocente: async () => [], programasParaCurso: async () => [] }))
vi.mock('@/lib/instituciones-server', () => ({ miInstitucion: m.mia }))
const captura = vi.hoisted(() => vi.fn())
vi.mock('@/lib/observability', () => ({ captureRouteFailure: captura }))
vi.mock('@/components/docente/panel-del-docente', () => ({ PanelDelDocente: () => null }))

import Pagina from './page'

beforeEach(() => {
  vi.clearAllMocks()
  m.getViewer.mockResolvedValue({ id: 'doc-1', isGuest: false, role: 'DOCENTE', email: 'a@x.com' })
  m.getTeacherViewer.mockResolvedValue({ id: 'doc-1', isGuest: false, role: 'DOCENTE' })
  m.plan.mockResolvedValue({})
  m.disponibles.mockResolvedValue(true)
  m.mia.mockResolvedValue({ id: 1, nombre: 'I', rol: 'docente' })
  m.estados.mockResolvedValue(new Map())
  m.cursos.mockResolvedValue([])
  m.sql.mockResolvedValue([])
  m.semana.mockResolvedValue({ resumen: { total: 2 }, examenes: [] })
  m.tareas.mockResolvedValue([{ id: 1, title: 'Primer parcial', created_at: new Date('2026-12-01T10:00:00Z') }])
})

describe('/teacher · acceso a «Cursos del instituto» (BZ5)', () => {
  it('la docente de un instituto, con los cursos disponibles: el panel recibe el acceso', async () => {
    expect((await Pagina({ searchParams: Promise.resolve({}) })).props.cursosDelInstituto).toBe(true)
  })
  it('E11: la coordinación que da clases (materias o un curso) también recibe el acceso', async () => {
    m.mia.mockResolvedValue({ id: 1, nombre: 'I', rol: 'coordinacion' })
    m.sql.mockResolvedValue([{ '?column?': 1 }])
    expect((await Pagina({ searchParams: Promise.resolve({}) })).props.cursosDelInstituto).toBe(true)
    m.sql.mockResolvedValue([])
    m.cursos.mockResolvedValue([{ id: 1, nombre: 'Curso 1', programaId: 5, programa: 'P', linkVigente: true, venceEl: null, creadoEl: '2026-12-01T00:00:00.000Z' }])
    expect((await Pagina({ searchParams: Promise.resolve({}) })).props.cursosDelInstituto).toBe(true)
  })
  it('L63 (ux75-1): la que solo coordina (sin cursos ni materias propias) no', async () => {
    m.mia.mockResolvedValue({ id: 1, nombre: 'I', rol: 'coordinacion' })
    expect((await Pagina({ searchParams: Promise.resolve({}) })).props.cursosDelInstituto).toBe(false)
    // Sin poder leer sus cursos, el acceso queda.
    m.cursos.mockRejectedValue(new Error('x'))
    expect((await Pagina({ searchParams: Promise.resolve({}) })).props.cursosDelInstituto).toBe(true)
  })
  it('sin las llaves, sin instituto o si la lectura falla: sin acceso', async () => {
    m.disponibles.mockResolvedValue(false)
    expect((await Pagina({ searchParams: Promise.resolve({}) })).props.cursosDelInstituto).toBe(false)
    m.disponibles.mockResolvedValue(true)
    m.mia.mockResolvedValue(null)
    expect((await Pagina({ searchParams: Promise.resolve({}) })).props.cursosDelInstituto).toBe(false)
    m.mia.mockRejectedValue(new Error('x'))
    expect((await Pagina({ searchParams: Promise.resolve({}) })).props.cursosDelInstituto).toBe(false)
  })
})

describe('/teacher · lo del instituto se lee solo en «Hoy» (L22-c, C422)', () => {
  const lecturas = () => [m.disponibles, m.mia, m.estados, m.cursos]
  it('en las otras secciones no hace ninguna de las cuatro lecturas', async () => {
    for (const q of [{ seccion: 'tareas' }, { seccion: 'alumnos' }, { seccion: 'materias' }, { vista: 'grupos' }, { agregar: '1' }]) {
      vi.clearAllMocks()
      const { props } = await Pagina({ searchParams: Promise.resolve(q) })
      for (const lectura of lecturas()) expect(lectura, JSON.stringify(q)).not.toHaveBeenCalled()
      expect(props).toMatchObject({ cursosDelInstituto: false, sugerenciasVencidas: [], linksPorVencer: [] })
    }
  })
  it('sin sección y con ?seccion=hoy las hace', async () => {
    for (const q of [{}, { seccion: 'hoy' }]) {
      vi.clearAllMocks()
      expect((await Pagina({ searchParams: Promise.resolve(q) })).props.cursosDelInstituto).toBe(true)
      for (const lectura of lecturas()) expect(lectura, JSON.stringify(q)).toHaveBeenCalledTimes(1)
    }
  })
})

describe('/teacher · sugerencias vencidas en «Hoy» (CR2)', () => {
  const hace = (dias: number) => new Date(Date.now() - dias * 86_400_000).toISOString()
  it('pasa solo las vencidas en los últimos 7 días, con el nombre del curso', async () => {
    m.estados.mockResolvedValue(new Map([
      [1, { estado: 'vencida', vencioEl: hace(3), curso: 'Uno' }],
      [2, { estado: 'vencida', vencioEl: hace(10), curso: 'Dos' }],
      [3, { estado: 'vigente', venceEl: hace(-2), curso: 'Tres' }],
    ]))
    expect((await Pagina({ searchParams: Promise.resolve({}) })).props.sugerenciasVencidas).toEqual([{ cursoId: 1, curso: 'Uno' }])
  })
  it('con dos vencidas recientes pasan las dos', async () => {
    m.estados.mockResolvedValue(new Map([[1, { estado: 'vencida', vencioEl: hace(1), curso: 'Uno' }], [2, { estado: 'vencida', vencioEl: hace(6), curso: 'Dos' }]]))
    expect((await Pagina({ searchParams: Promise.resolve({}) })).props.sugerenciasVencidas).toHaveLength(2)
  })
  it('sin cursosDelInstituto no se lee nada', async () => {
    m.mia.mockResolvedValue(null)
    const el = await Pagina({ searchParams: Promise.resolve({}) })
    expect(el.props.sugerenciasVencidas).toEqual([])
    expect(m.estados).not.toHaveBeenCalled()
  })
  it('si la lectura falla, queda el acceso sin el dato', async () => {
    m.estados.mockRejectedValue(new Error('x'))
    const el = await Pagina({ searchParams: Promise.resolve({}) })
    expect(el.props.cursosDelInstituto).toBe(true)
    expect(el.props.sugerenciasVencidas).toEqual([])
  })
})

describe('/teacher · links de curso por vencer en «Hoy» (L21-b)', () => {
  const curso = (id: number, venceEl: string, linkVigente: boolean) => ({ id, nombre: `Curso ${id}`, programaId: 5, programa: 'P', linkVigente, venceEl, creadoEl: '2026-12-01T00:00:00.000Z' })
  const leer = async () => (await Pagina({ searchParams: Promise.resolve({}) })).props
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-27T15:00:00.000Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('pasa los que están por vencer y los vencidos hace hasta 7 días, sin nada más', async () => {
    m.cursos.mockResolvedValue([
      curso(1, '2026-12-30T15:00:00.000Z', true),
      curso(2, '2027-01-16T15:00:00.000Z', true),
      curso(3, '2026-12-25T15:00:00.000Z', false),
      curso(4, '2026-12-17T15:00:00.000Z', false),
    ])
    expect((await leer()).linksPorVencer).toEqual([
      { cursoId: 1, curso: 'Curso 1', estado: 'vencePronto', venceEl: '2026-12-30T15:00:00.000Z' },
      { cursoId: 3, curso: 'Curso 3', estado: 'vencido', venceEl: '2026-12-25T15:00:00.000Z' },
    ])
    expect(m.cursos).toHaveBeenCalledWith('doc-1')
  })
  it('sin cursosDelInstituto no se lee nada', async () => {
    m.mia.mockResolvedValue(null)
    expect((await leer()).linksPorVencer).toEqual([])
    expect(m.cursos).not.toHaveBeenCalled()
  })
  it('si la lectura falla, «Hoy» queda como estaba (con las sugerencias) y se avisa', async () => {
    m.cursos.mockRejectedValue(new Error('x'))
    m.estados.mockResolvedValue(new Map([[1, { estado: 'vencida', vencioEl: '2026-12-25T15:00:00.000Z', curso: 'Uno' }]]))
    const props = await leer()
    expect(props.cursosDelInstituto).toBe(true)
    expect(props.linksPorVencer).toEqual([])
    expect(props.sugerenciasVencidas).toEqual([{ cursoId: 1, curso: 'Uno' }])
    expect(captura).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ operation: 'links-por-vencer' }))
  })
  it('si fallan las sugerencias, los links llegan igual', async () => {
    m.estados.mockRejectedValue(new Error('x'))
    m.cursos.mockResolvedValue([curso(1, '2026-12-30T15:00:00.000Z', true)])
    expect((await leer()).linksPorVencer).toHaveLength(1)
  })
})

describe('/teacher · «Esta semana» desde el servidor (EQB7.1)', () => {
  it('en «Hoy» la lee y se la pasa al panel', async () => {
    const el = await Pagina({ searchParams: Promise.resolve({}) })
    expect(m.semana).toHaveBeenCalledWith('doc-1', null, { conCerradas: true })
    expect(el.props.estaSemanaInicial).toEqual({ resumen: { total: 2 }, examenes: [] })
  })
  it('también con ?seccion=hoy', async () => {
    expect((await Pagina({ searchParams: Promise.resolve({ seccion: 'hoy' }) })).props.estaSemanaInicial).toBeDefined()
  })
  it('en las otras secciones no la lee', async () => {
    for (const q of [{ seccion: 'tareas' }, { seccion: 'alumnos' }, { vista: 'grupos' }, { agregar: '1' }]) {
      m.semana.mockClear()
      expect((await Pagina({ searchParams: Promise.resolve(q) })).props.estaSemanaInicial).toBeUndefined()
      expect(m.semana).not.toHaveBeenCalled()
    }
  })
  it('si la lectura falla, el panel recibe el resto y la pide desde el navegador', async () => {
    m.semana.mockRejectedValue(new Error('x'))
    const el = await Pagina({ searchParams: Promise.resolve({}) })
    expect(el.props.estaSemanaInicial).toBeUndefined()
    expect(el.props.cursosDelInstituto).toBe(true)
  })
  it('se lee en paralelo con el plan', async () => {
    let soltar: (v: unknown) => void = () => {}
    m.plan.mockImplementation(() => new Promise((r) => { soltar = r }))
    const pedido = Pagina({ searchParams: Promise.resolve({}) })
    await vi.waitFor(() => expect(m.semana).toHaveBeenCalledTimes(1))
    soltar({})
    await pedido
  })
})

describe('/teacher · tope a «Esta semana» (EQB7.1b)', () => {
  it('pasado el tope devuelve sin la semana y no avisa a Sentry', async () => {
    vi.useFakeTimers()
    try {
      m.semana.mockImplementation(() => new Promise(() => {}))
      const pedido = Pagina({ searchParams: Promise.resolve({}) })
      await vi.advanceTimersByTimeAsync(4001)
      const el = await pedido
      expect(el.props.estaSemanaInicial).toBeUndefined()
      expect(el.props.cursosDelInstituto).toBe(true)
      expect(captura).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })
  it('un error sí se avisa', async () => {
    m.semana.mockRejectedValue(new Error('x'))
    await Pagina({ searchParams: Promise.resolve({}) })
    expect(captura).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ operation: 'esta-semana-inicial' }))
  })
  it('lo del instituto se lee sin esperar al plan', async () => {
    m.plan.mockImplementation(() => new Promise(() => {}))
    void Pagina({ searchParams: Promise.resolve({}) })
    await vi.waitFor(() => {
      expect(m.mia).toHaveBeenCalled()
      expect(m.estados).toHaveBeenCalled()
    })
  })
})

describe('/teacher · Mis tareas desde el servidor (EQB9.1)', () => {
  const tareas = { seccion: 'tareas' }
  it('con ?seccion=tareas lee las tareas de ESTA docente y se las pasa al panel como JSON plano', async () => {
    const el = await Pagina({ searchParams: Promise.resolve(tareas) })
    expect(m.tareas).toHaveBeenCalledWith('doc-1', { resumen: true, conMandadas: true })
    expect(el.props.tareasIniciales).toEqual([{ id: 1, title: 'Primer parcial', created_at: '2026-12-01T10:00:00.000Z' }])
  })
  it('dos docentes seguidas: cada una recibe solo lo suyo', async () => {
    m.tareas.mockImplementation(async (id: string) => [{ id: 1, title: `de ${id}` }])
    const a = await Pagina({ searchParams: Promise.resolve(tareas) })
    m.getViewer.mockResolvedValue({ id: 'doc-2', isGuest: false, role: 'DOCENTE', email: 'b@x.com' })
    const b = await Pagina({ searchParams: Promise.resolve(tareas) })
    expect(a.props.tareasIniciales).toEqual([{ id: 1, title: 'de doc-1' }])
    expect(b.props.tareasIniciales).toEqual([{ id: 1, title: 'de doc-2' }])
  })
  it('en las otras secciones, y al armar una tarea, no las lee', async () => {
    for (const q of [{}, { seccion: 'hoy' }, { seccion: 'alumnos' }, { seccion: 'materias' }, { seccion: 'tareas', armar: '1' }]) {
      m.tareas.mockClear()
      expect((await Pagina({ searchParams: Promise.resolve(q) })).props.tareasIniciales).toBeUndefined()
      expect(m.tareas).not.toHaveBeenCalled()
    }
  })
  it('EQB9.1b · con un JWT que dice DOCENTE y una base que dice ALUMNO no lee las tareas (el cliente las pide)', async () => {
    m.getTeacherViewer.mockResolvedValue(null)
    const el = await Pagina({ searchParams: Promise.resolve(tareas) })
    expect(m.getTeacherViewer).toHaveBeenCalledTimes(1)
    expect(m.tareas).not.toHaveBeenCalled()
    expect(el.props.tareasIniciales).toBeUndefined()
  })
  it('EQB9.1b · pasa la hora del servidor para «Programada para…»', async () => {
    expect(Number.isNaN(new Date((await Pagina({ searchParams: Promise.resolve(tareas) })).props.ahoraDelServidor).getTime())).toBe(false)
  })
  it('sin sesión de docente no lee nada', async () => {
    m.getViewer.mockResolvedValue({ id: 'a', isGuest: false, role: 'ALUMNO', email: 'a@x.com' })
    expect((await Pagina({ searchParams: Promise.resolve(tareas) })).props.tareasIniciales).toBeUndefined()
    expect(m.tareas).not.toHaveBeenCalled()
  })
  it('si la lectura falla: el panel recibe el resto, la pide desde el navegador y se avisa', async () => {
    m.tareas.mockRejectedValue(new Error('x'))
    const el = await Pagina({ searchParams: Promise.resolve(tareas) })
    expect(el.props.tareasIniciales).toBeUndefined()
    expect(el.props.planInicial).toEqual({})
    expect(captura).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ operation: 'tareas-iniciales' }))
  })
  it('pasado el tope, sin tareas y sin avisar a Sentry', async () => {
    vi.useFakeTimers()
    try {
      m.tareas.mockImplementation(() => new Promise(() => {}))
      const pedido = Pagina({ searchParams: Promise.resolve(tareas) })
      await vi.advanceTimersByTimeAsync(4001)
      const el = await pedido
      expect(el.props.tareasIniciales).toBeUndefined()
      expect(captura).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })
  it('se lee en paralelo con el plan', async () => {
    m.plan.mockImplementation(() => new Promise(() => {}))
    void Pagina({ searchParams: Promise.resolve(tareas) })
    await vi.waitFor(() => expect(m.tareas).toHaveBeenCalledTimes(1))
  })
})

describe('/teacher · coordinación y curso del instituto en «Hoy» (L28-b, C448 y C449)', () => {
  const leer = async (q: Record<string, string> = {}) => (await Pagina({ searchParams: Promise.resolve(q) })).props
  const curso = { id: 1, nombre: 'Curso 1', programaId: 5, programa: 'P', linkVigente: true, venceEl: null, creadoEl: '2026-12-01T00:00:00.000Z' }
  it('la coordinación lo recibe; la docente y quien no integra, no', async () => {
    m.mia.mockResolvedValue({ id: 1, nombre: 'I', rol: 'coordinacion' })
    expect((await leer()).coordinacion).toBe(true)
    m.mia.mockResolvedValue({ id: 1, nombre: 'I', rol: 'docente' })
    expect((await leer()).coordinacion).toBe(false)
    m.mia.mockResolvedValue(null)
    expect((await leer()).coordinacion).toBe(false)
  })
  it('como en Mi cuenta, la coordinación no depende de que los cursos estén disponibles', async () => {
    m.mia.mockResolvedValue({ id: 1, nombre: 'I', rol: 'coordinacion' })
    m.disponibles.mockResolvedValue(false)
    expect(await leer()).toMatchObject({ coordinacion: true, cursosDelInstituto: false, conCursoDelInstituto: false })
    m.disponibles.mockRejectedValue(new Error('x'))
    expect(await leer()).toMatchObject({ coordinacion: true, cursosDelInstituto: false })
  })
  it('con al menos un curso abierto lo avisa; sin cursos o si la lectura falla, no', async () => {
    expect((await leer()).conCursoDelInstituto).toBe(false)
    m.cursos.mockResolvedValue([curso])
    expect((await leer()).conCursoDelInstituto).toBe(true)
    m.cursos.mockRejectedValue(new Error('x'))
    expect((await leer()).conCursoDelInstituto).toBe(false)
  })
  it('fuera de «Hoy» no se pasa nada', async () => {
    m.mia.mockResolvedValue({ id: 1, nombre: 'I', rol: 'coordinacion' })
    expect(await leer({ seccion: 'tareas' })).toMatchObject({ coordinacion: false, conCursoDelInstituto: false })
  })
})

describe('/teacher · coordinación sin materias, desde el servidor (L37-d, C518)', () => {
  const leer = async (q: Record<string, string> = {}) => (await Pagina({ searchParams: Promise.resolve(q) })).props
  const consulta = () => (m.sql.mock.calls[0][0] as string[]).join('?').replace(/\s+/g, ' ')
  beforeEach(() => {
    m.mia.mockResolvedValue({ id: 1, nombre: 'I', rol: 'coordinacion' })
  })
  it('sin materias lo pasa en true, con el criterio de la lista y LIMIT 1', async () => {
    expect((await leer()).coordinaSinMaterias).toBe(true)
    expect(m.sql).toHaveBeenCalledTimes(1)
    expect(consulta()).toContain('SELECT 1 FROM teacher_programs')
    expect(consulta()).toContain("status = 'active'")
    expect(consulta()).toContain("COALESCE((to_jsonb(teacher_programs) ->> 'personal')::boolean, false) = false")
    expect(consulta()).toContain('LIMIT 1')
    expect(m.sql.mock.calls[0]).toContain('doc-1')
  })
  it('con materias, false', async () => {
    m.sql.mockResolvedValue([{ '?column?': 1 }])
    expect((await leer()).coordinaSinMaterias).toBe(false)
  })
  it('no depende de que los cursos estén disponibles', async () => {
    m.disponibles.mockResolvedValue(false)
    expect((await leer()).coordinaSinMaterias).toBe(true)
  })
  it('si la lectura falla, false y se avisa', async () => {
    m.sql.mockRejectedValue(new Error('x'))
    expect((await leer()).coordinaSinMaterias).toBe(false)
    expect(captura).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ operation: 'coordinacion-sin-materias' }))
  })
  it('sin coordinación o fuera de «Hoy» no consulta', async () => {
    // L55 (C670): con los cursos disponibles, la docente sin curso abierto sí consulta sus materias; acá se mira solo lo de coordinar.
    m.disponibles.mockResolvedValue(false)
    m.mia.mockResolvedValue({ id: 1, nombre: 'I', rol: 'docente' })
    expect((await leer()).coordinaSinMaterias).toBe(false)
    m.mia.mockResolvedValue({ id: 1, nombre: 'I', rol: 'coordinacion' })
    expect((await leer({ seccion: 'tareas' })).coordinaSinMaterias).toBe(false)
    expect(m.sql).not.toHaveBeenCalled()
  })
  it('con un JWT que dice DOCENTE y una base que no, no consulta', async () => {
    m.getTeacherViewer.mockResolvedValue(null)
    expect((await leer()).coordinaSinMaterias).toBe(false)
    expect(m.sql).not.toHaveBeenCalled()
  })
})

describe('/teacher · docente con un curso del instituto y sin materias propias (L46, C579)', () => {
  const leer = async (q: Record<string, string> = {}) => (await Pagina({ searchParams: Promise.resolve(q) })).props
  const curso = { id: 4, nombre: 'Curso', programaId: 5, programa: 'P', linkVigente: true, venceEl: null, creadoEl: '2026-12-01T00:00:00.000Z' }
  beforeEach(() => {
    m.cursos.mockResolvedValue([curso])
  })
  it('con curso abierto y sin materias lo pasa en true, con la misma consulta de la coordinación', async () => {
    expect((await leer()).soloCursosDelInstituto).toBe(true)
    expect(m.sql).toHaveBeenCalledTimes(1)
    expect((m.sql.mock.calls[0][0] as string[]).join('?')).toContain('FROM teacher_programs')
  })
  it('con materias, sin cursos abiertos o fuera de «Hoy»: false', async () => {
    m.sql.mockResolvedValue([{ '?column?': 1 }])
    expect((await leer()).soloCursosDelInstituto).toBe(false)
    m.cursos.mockResolvedValue([])
    expect((await leer()).soloCursosDelInstituto).toBe(false)
    m.sql.mockClear()
    m.cursos.mockResolvedValue([curso])
    expect((await leer({ seccion: 'tareas' })).soloCursosDelInstituto).toBe(false)
    expect(m.sql).not.toHaveBeenCalled()
  })
  it('la coordinación sigue por C512: false', async () => {
    m.mia.mockResolvedValue({ id: 1, nombre: 'I', rol: 'coordinacion' })
    expect(await leer()).toMatchObject({ soloCursosDelInstituto: false, coordinaSinMaterias: true })
  })
  it('si la lectura falla o la base dice que no es docente: false', async () => {
    m.sql.mockRejectedValue(new Error('x'))
    expect((await leer()).soloCursosDelInstituto).toBe(false)
    m.sql.mockClear()
    m.getTeacherViewer.mockResolvedValue(null)
    expect((await leer()).soloCursosDelInstituto).toBe(false)
    expect(m.sql).not.toHaveBeenCalled()
  })
})
