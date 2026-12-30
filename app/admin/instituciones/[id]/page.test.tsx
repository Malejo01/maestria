import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  admin: vi.fn(),
  obtener: vi.fn(),
  programas: vi.fn(),
  duenos: vi.fn(),
  invitaciones: vi.fn(),
  docentes: vi.fn(),
  cursos: vi.fn(),
  captura: vi.fn(),
  docentesProps: vi.fn(),
  editorProps: vi.fn(),
  comoVa: vi.fn(),
  cursosAbiertos: vi.fn(),
  calendarioProps: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))
// L62-6 · El rótulo de las invitaciones tiene sus tests (l62c): acá, como sin la 094.
vi.mock('@/lib/rotulo-de-invitacion-server', () => ({ rotulosDeInvitaciones: async () => null }))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'localhost' }) }))
vi.mock('next/navigation', () => ({ notFound: m.notFound }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: m.admin }))
vi.mock('@/lib/instituciones', () => ({ institucionesActivas: () => true }))
vi.mock('@/lib/instituciones-admin-server', () => ({ invitacionesDelInstituto: m.invitaciones, docentesDelInstituto: m.docentes, cursosDeLasDocentes: m.cursos }))
vi.mock('@/lib/portal-institucion', () => ({ portalGlobalActivo: () => true }))
vi.mock('@/lib/portal-institucion-server', () => ({ obtenerInstitucion: m.obtener, institutoDeLosProgramas: m.duenos }))
vi.mock('@/lib/programas-compartidos-server', () => ({ listarProgramas: m.programas }))
vi.mock('@/lib/como-va-el-instituto-server', () => ({ comoVaElInstituto: m.comoVa }))
vi.mock('@/lib/cerrar-cursos-server', () => ({ cursosAbiertosPorPrograma: m.cursosAbiertos }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captura }))
vi.mock('@/components/admin/instituciones/editor-de-institucion', () => ({ EditorDeInstitucion: (p: { antesDeProgramas?: React.ReactNode }) => {
    m.editorProps(p)
    return <div data-editor>{p.antesDeProgramas}</div>
  } }))
vi.mock('@/components/admin/instituciones/calendario-del-instituto', () => ({
  CalendarioDelInstituto: (p: unknown) => {
    m.calendarioProps(p)
    return <div data-calendario />
  },
}))
vi.mock('@/components/admin/instituciones/como-va-el-instituto', () => ({ ComoVaElInstituto: () => <div data-como-va /> }))
vi.mock('@/components/admin/instituciones/docentes-del-instituto', () => ({
  DocentesDelInstituto: (p: unknown) => {
    m.docentesProps(p)
    return <div data-docentes />
  },
}))

import { renderToStaticMarkup } from 'react-dom/server'
import Pagina from './page'

const params = Promise.resolve({ id: '7' })

beforeEach(() => {
  vi.clearAllMocks()
  m.admin.mockResolvedValue({ id: 'admin' })
  m.cursosAbiertos.mockResolvedValue({ 1: 2 })
  m.obtener.mockResolvedValue({ id: 7, nombre: 'Instituto Ejemplo', slug: 'ejemplo' })
  m.programas.mockResolvedValue([])
  m.duenos.mockResolvedValue({})
  m.invitaciones.mockResolvedValue([{ id: 1, creadaEl: new Date('2026-12-01T12:00:00Z'), venceEl: new Date('2026-12-08T12:00:00Z'), estado: 'vigente' }])
  m.comoVa.mockResolvedValue([{ programaId: 1, nombre: 'P', entraron: 1, aceptaron: 0, sobre: 'todos', diagnostico: 0, practicaron: 0 }])
  m.docentes.mockResolvedValue([{ userId: 'secreto-1', nombre: 'Docente Uno', rol: 'docente', seSumoEl: new Date() }])
  m.cursos.mockResolvedValue([{ userId: 'secreto-1', abiertos: 2, conLinkVigente: 1, seSumaron: 4, comparten: 3 }])
})

describe('/admin/instituciones/[id] (CW1)', () => {
  it('CZ3b · el editor recibe el nivel de cada programa, sin otra consulta', async () => {
    m.programas.mockResolvedValue([
      { id: 1, nombre: 'P1', carrera: 'C', nivel: 'Superior', estado: 'publicado' },
      { id: 2, nombre: 'P2', carrera: 'C', nivel: 'Secundario', estado: 'archivado' },
    ])
    renderToStaticMarkup(await Pagina({ params }))
    const { programas } = m.editorProps.mock.calls[0][0] as { programas: { id: number; nivel: string }[] }
    expect(programas.map((p) => [p.id, p.nivel])).toEqual([[1, 'Superior'], [2, 'Secundario']])
  })

  it('L19-c · el editor recibe el año de cada programa y si la variable global está prendida', async () => {
    m.programas.mockResolvedValue([
      { id: 1, nombre: 'P1', carrera: 'C', anio: 2, nivel: 'Superior', estado: 'publicado' },
      { id: 2, nombre: 'P2', carrera: 'C', anio: null, nivel: 'Superior', estado: 'publicado' },
    ])
    renderToStaticMarkup(await Pagina({ params }))
    const { programas, portalGlobal } = m.editorProps.mock.calls[0][0] as { programas: { anio: number | null }[]; portalGlobal: boolean }
    expect(programas.map((p) => p.anio)).toEqual([2, null])
    expect(portalGlobal).toBe(true)
  })

  it('L20-c · el editor recibe la clave de cada programa: el slug, o el id si no tiene', async () => {
    m.programas.mockResolvedValue([
      { id: 1, slug: 'p-uno', nombre: 'P1', carrera: 'C', anio: 1, nivel: 'Superior', estado: 'publicado' },
      { id: 2, slug: null, nombre: 'P2', carrera: 'C', anio: null, nivel: 'Superior', estado: 'borrador' },
    ])
    renderToStaticMarkup(await Pagina({ params }))
    const { programas } = m.editorProps.mock.calls[0][0] as { programas: { clave: string }[] }
    expect(programas.map((p) => p.clave)).toEqual(['p-uno', '2'])
  })

  it('DE3 · la ficha le pasa a DocentesDelInstituto el mismo `base` que al editor', async () => {
    renderToStaticMarkup(await Pagina({ params }))
    const editor = m.editorProps.mock.calls[0][0] as { base: string }
    const docentes = m.docentesProps.mock.calls[0][0] as { origen: string }
    expect(editor.base).toBeTruthy()
    expect(docentes.origen).toBe(editor.base)
  })

  it('COM4b · dibuja el calendario con lo que leyó (con la 081) y con la válvula cerrada si no', async () => {
    const turno = { tipo: 'mesa', nombre: 'Mesa de febrero', desde: '2027-02-08', hasta: '2027-03-12' }
    m.obtener.mockResolvedValue({ id: 7, nombre: 'Instituto Ejemplo', slug: 'ejemplo', calendario: [turno], conCalendario: true })
    expect(renderToStaticMarkup(await Pagina({ params }))).toContain('data-calendario')
    expect(m.calendarioProps.mock.calls[0][0]).toEqual({ institucionId: 7, calendario: [turno], conCalendario: true })
    m.calendarioProps.mockClear()
    m.obtener.mockResolvedValue({ id: 7, nombre: 'Instituto Ejemplo', slug: 'ejemplo', calendario: [], conCalendario: false })
    renderToStaticMarkup(await Pagina({ params }))
    expect(m.calendarioProps.mock.calls[0][0]).toEqual({ institucionId: 7, calendario: [], conCalendario: false })
  })

  it('COM7 · la ficha enlaza al informe del piloto del instituto', async () => {
    const html = renderToStaticMarkup(await Pagina({ params }))
    expect(html).toContain('href="/admin/instituciones/7/informe"')
    expect(html).toContain('Informe del piloto')
  })

  // L57 (C686): el id de la docente sí viaja, para enlazar a su ficha del admin.
  it('dibuja la sección de docentes y le pasa el id para enlazar a su ficha', async () => {
    const html = renderToStaticMarkup(await Pagina({ params }))
    expect(html).toContain('data-docentes')
    expect((m.docentesProps.mock.calls[0][0] as { docentes: { id: string }[] }).docentes[0].id).toBe('secreto-1')
  })

  it('L59 · arriba, un link que baja a la sección de docentes', async () => {
    const html = renderToStaticMarkup(await Pagina({ params }))
    expect(html).toMatch(/<a[^>]*href="#docentes"[^>]*>Ir a docentes<\/a>/)
    expect(html).toMatch(/<div id="docentes"[^>]*><div data-docentes/)
  })

  it('L59 · sin la sección de docentes, no hay link', async () => {
    m.docentes.mockRejectedValue(new Error('x'))
    expect(renderToStaticMarkup(await Pagina({ params }))).not.toContain('#docentes')
  })

  it('si la lectura de docentes falla: la sección no se dibuja, el resto sí, y el error queda registrado', async () => {
    m.docentes.mockRejectedValue(new Error('base caída'))
    const html = renderToStaticMarkup(await Pagina({ params }))
    expect(html).not.toContain('data-docentes')
    expect(html).toContain('data-editor')
    expect(m.captura).toHaveBeenCalledTimes(1)
  })

  it('si falla la de invitaciones: lo mismo', async () => {
    m.invitaciones.mockRejectedValue(new Error('base caída'))
    const html = renderToStaticMarkup(await Pagina({ params }))
    expect(html).not.toContain('data-docentes')
    expect(html).toContain('data-editor')
  })

  it('quien no es admin: 404 sin leer nada', async () => {
    m.admin.mockResolvedValue(null)
    await expect(Pagina({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.obtener).not.toHaveBeenCalled()
  })
})

describe('/admin/instituciones/[id] (CX3)', () => {
  it('dibuja «Cómo les va» dentro del editor (antesDeProgramas, CX6)', async () => {
    const html = renderToStaticMarkup(await Pagina({ params }))
    expect(html).toMatch(/<div data-editor[^>]*><div data-como-va/)
    expect(m.comoVa).toHaveBeenCalledWith(7)
  })
  it('sin slug no lee ni dibuja', async () => {
    m.obtener.mockResolvedValue({ id: 7, nombre: 'Instituto Ejemplo', slug: null })
    const html = renderToStaticMarkup(await Pagina({ params }))
    expect(html).not.toContain('data-como-va')
    expect(m.comoVa).not.toHaveBeenCalled()
  })
  it('sin programas asignados o sin migración, no se dibuja', async () => {
    for (const v of [[], 'sin_migracion']) {
      m.comoVa.mockResolvedValue(v)
      expect(renderToStaticMarkup(await Pagina({ params }))).not.toContain('data-como-va')
    }
  })
  it('si la lectura falla: no se dibuja, el resto sí, y se avisa', async () => {
    m.comoVa.mockRejectedValue(new Error('base caída'))
    const html = renderToStaticMarkup(await Pagina({ params }))
    expect(html).not.toContain('data-como-va')
    expect(html).toContain('data-editor')
    expect(html).toContain('data-docentes')
    expect(m.captura).toHaveBeenCalledTimes(1)
  })
})

describe('/admin/instituciones/[id] (DB5 · lecturas en paralelo)', () => {
  const manual = <T,>() => {
    let resolver!: (v: T) => void
    const promesa = new Promise<T>((r) => (resolver = r))
    return { promesa, resolver }
  }
  const tick = () => new Promise((r) => setTimeout(r, 0))

  it('las seis lecturas se piden antes de que se resuelva la primera', async () => {
    const p = manual<never[]>()
    const d = manual<Record<number, never>>()
    const inv = manual<never[]>()
    const doc = manual<never[]>()
    const cur = manual<null>()
    const cv = manual<never[]>()
    m.programas.mockReturnValue(p.promesa)
    m.duenos.mockReturnValue(d.promesa)
    m.invitaciones.mockReturnValue(inv.promesa)
    m.docentes.mockReturnValue(doc.promesa)
    m.cursos.mockReturnValue(cur.promesa)
    m.comoVa.mockReturnValue(cv.promesa)
    const render = Pagina({ params })
    await tick()
    for (const fn of [m.programas, m.duenos, m.invitaciones, m.docentes, m.cursos, m.comoVa]) expect(fn).toHaveBeenCalledTimes(1)
    p.resolver([]); d.resolver({}); inv.resolver([]); doc.resolver([]); cur.resolver(null); cv.resolver([])
    expect(renderToStaticMarkup(await render)).toContain('data-editor')
  })

  it('si una lectura falla, las otras secciones se dibujan', async () => {
    m.comoVa.mockRejectedValue(new Error('base caída'))
    m.cursos.mockRejectedValue(new Error('base caída'))
    const html = renderToStaticMarkup(await Pagina({ params }))
    expect(html).toContain('data-editor')
    expect(html).toContain('data-docentes')
    expect(html).not.toContain('data-como-va')
  })

  it('sin admin no se pide nada', async () => {
    m.admin.mockResolvedValue(null)
    await expect(Pagina({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    for (const fn of [m.obtener, m.programas, m.duenos, m.invitaciones, m.docentes, m.cursos, m.comoVa]) expect(fn).not.toHaveBeenCalled()
  })
})

describe('/admin/instituciones/[id] (CY2)', () => {
  const props = () => m.docentesProps.mock.calls[0][0] as { docentes: Record<string, unknown>[] }
  it('le pasa a la docente solo los conteos de sus cursos', async () => {
    m.docentes.mockResolvedValue([
      { userId: 'secreto-1', nombre: 'Docente Uno', rol: 'docente', seSumoEl: new Date() },
      { userId: 'secreto-2', nombre: 'Docente Dos', rol: 'docente', seSumoEl: new Date() },
      { userId: 'secreto-3', nombre: 'Coordinación', rol: 'coordinacion', seSumoEl: new Date() },
    ])
    renderToStaticMarkup(await Pagina({ params }))
    expect(m.cursos).toHaveBeenCalledWith(7)
    const [uno, dos, coord] = props().docentes
    expect(uno.cursos).toEqual({ abiertos: 2, conLinkVigente: 1, seSumaron: 4, comparten: 3 })
    expect(dos.cursos).toEqual({ abiertos: 0, conLinkVigente: 0, seSumaron: 0, comparten: 0 })
    expect(coord.cursos).toBeUndefined()
  })
  it.each([null, 'sin_migracion'])('con %s las docentes se dibujan como hoy', async (v) => {
    m.cursos.mockResolvedValue(v)
    renderToStaticMarkup(await Pagina({ params }))
    expect(props().docentes[0]).toEqual({ id: 'secreto-1', nombre: 'Docente Uno', esCoordinacion: false })
  })
  it('si la lectura de cursos falla: las docentes siguen, sin la línea, y se avisa', async () => {
    m.cursos.mockRejectedValue(new Error('base caída'))
    const html = renderToStaticMarkup(await Pagina({ params }))
    expect(html).toContain('data-docentes')
    expect(props().docentes[0].cursos).toBeUndefined()
    expect(m.captura).toHaveBeenCalledTimes(1)
  })
  it('quien no es admin: 404 antes de leer cursos', async () => {
    m.admin.mockResolvedValue(null)
    await expect(Pagina({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.cursos).not.toHaveBeenCalled()
  })
})

describe('L37-a · C509: el editor del instituto recibe los cursos abiertos por programa', () => {
  it('la cuenta por programa', async () => {
    renderToStaticMarkup(await Pagina({ params }))
    expect(m.editorProps.mock.calls[0][0]).toMatchObject({ cursosAbiertos: { 1: 2 } })
  })

  it('si la lectura falla, la página sale igual y se registra', async () => {
    m.cursosAbiertos.mockRejectedValue(new Error('x'))
    renderToStaticMarkup(await Pagina({ params }))
    expect(m.editorProps.mock.calls[0][0]).toMatchObject({ cursosAbiertos: null })
    expect(m.captura).toHaveBeenCalled()
  })
})
