import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS302b · preparar el grupo de la primera materia: sin docente 403; el plan puede bloquear (generar o crear grupos) sin escribir; materia inválida 400; materia ajena = inexistente (404); camino feliz con el id de la docente. */
const m = vi.hoisted(() => ({
  docente: { id: 'docente-1', email: 'd@x.invalid' } as { id: string; email: string } | null,
  bloqueoGenerar: null as Response | null,
  bloqueoGrupo: null as Response | null,
  asegurar: vi.fn(),
  abierto: vi.fn(),
  bloqueoLlamado: vi.fn(),
  disponibles: vi.fn(),
  cursos: vi.fn(),
  sql: vi.fn(),
  lugares: vi.fn(),
  resumen: vi.fn(),
  delCurso: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({ lugaresDeLosCursos: m.lugares }))
vi.mock('@/lib/planes-server', () => ({ resumenDelPlan: m.resumen, bloqueoParaGenerar: vi.fn(async () => m.bloqueoGenerar), bloqueoParaCrearGrupo: vi.fn(async () => { m.bloqueoLlamado(); return m.bloqueoGrupo }) }))
vi.mock('@/lib/onboarding-docente-server', () => ({ asegurarGrupoDe: m.asegurar, grupoAbiertoDe: m.abierto }))

vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles, cursosDeLaDocente: m.cursos }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/grupo-del-curso-server', () => ({ gruposDelCursoDeLaDocente: m.delCurso }))

import { GET, POST } from './route'

const pedir = (c: unknown) => POST(new Request('http://x.test/api', { method: 'POST', body: typeof c === 'string' ? c : JSON.stringify(c) }))

beforeEach(() => {
  m.docente = { id: 'docente-1', email: 'd@x.invalid' }
  m.bloqueoGenerar = null
  m.bloqueoGrupo = null
  m.bloqueoLlamado.mockReset()
  m.abierto.mockReset().mockResolvedValue({ materia: { id: 3, subject_name: 'M' }, grupo: null })
  m.asegurar.mockReset().mockResolvedValue({ id: 5, codigo: 'ABC234' })
  m.delCurso.mockReset().mockResolvedValue({ codigos: [], grupos: [], materias: [] })
})

describe('POST /api/teacher/onboarding/grupo', () => {
  it('sin docente: 403 y no escribe', async () => {
    m.docente = null
    expect((await pedir({ teacherProgramId: 3 })).status).toBe(403)
    expect(m.asegurar).not.toHaveBeenCalled()
  })

  it('plan vencido: devuelve el bloqueo y no escribe', async () => {
    m.bloqueoGenerar = new Response('{}', { status: 402 })
    expect((await pedir({ teacherProgramId: 3 })).status).toBe(402)
    expect(m.asegurar).not.toHaveBeenCalled()
  })

  it('sin cupo de grupos: devuelve el bloqueo y no escribe', async () => {
    m.bloqueoGrupo = new Response('{}', { status: 402 })
    expect((await pedir({ teacherProgramId: 3 })).status).toBe(402)
    expect(m.asegurar).not.toHaveBeenCalled()
  })

  it('grupo existente con el cupo lleno: 200 con el grupo y sin mirar el cupo', async () => {
    m.bloqueoGrupo = new Response('{}', { status: 402 })
    m.abierto.mockResolvedValue({ materia: { id: 3, subject_name: 'M' }, grupo: { id: 7, nombre: 'M', codigo: 'XYZ234' } })
    const res = await pedir({ teacherProgramId: 3 })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ grupo: { id: 7, nombre: 'M', codigo: 'XYZ234' } })
    expect(m.bloqueoLlamado).not.toHaveBeenCalled()
    expect(m.asegurar).not.toHaveBeenCalled()
  })

  it.each([['cuerpo roto', 'no es json'], ['sin materia', {}], ['materia cero', { teacherProgramId: 0 }], ['materia con decimales', { teacherProgramId: 1.5 }], ['materia de texto', { teacherProgramId: 'x' }]])(
    '%s: 400 y no escribe',
    async (_n, c) => {
      expect((await pedir(c)).status).toBe(400)
      expect(m.asegurar).not.toHaveBeenCalled()
    },
  )

  it('ux74 · materia de un curso del instituto sin grupo: 409 con la salida, sin crear ni mirar el cupo', async () => {
    m.delCurso.mockResolvedValue({ codigos: [], grupos: [], materias: [3] })
    const res = await pedir({ teacherProgramId: 3 })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'Esta materia es de un curso del instituto: mandales el link del curso.', soloPorElInstituto: true })
    expect(m.delCurso).toHaveBeenCalledWith('docente-1')
    expect(m.asegurar).not.toHaveBeenCalled()
    expect(m.bloqueoLlamado).not.toHaveBeenCalled()
  })

  it('ux74 · con el grupo ya creado, se devuelve como siempre', async () => {
    m.delCurso.mockResolvedValue({ codigos: ['XYZ234'], grupos: [7], materias: [3] })
    m.abierto.mockResolvedValue({ materia: { id: 3, subject_name: 'M' }, grupo: { id: 7, nombre: 'M', codigo: 'XYZ234' } })
    expect((await pedir({ teacherProgramId: 3 })).status).toBe(200)
    expect(m.asegurar).not.toHaveBeenCalled()
  })

  it('materia ajena o inexistente: 404', async () => {
    m.abierto.mockResolvedValue({ materia: null, grupo: null })
    expect((await pedir({ teacherProgramId: 3 })).status).toBe(404)
  })

  it('camino feliz: asegura el grupo de la materia de la docente', async () => {
    const res = await pedir({ teacherProgramId: 3 })
    expect(await res.json()).toEqual({ grupo: { id: 5, codigo: 'ABC234' } })
    expect(m.asegurar).toHaveBeenCalledWith('docente-1', 3)
  })

  it('falla la base: 500', async () => {
    m.abierto.mockRejectedValue(new Error('boom'))
    expect((await pedir({ teacherProgramId: 3 })).status).toBe(500)
  })
})

describe('L28 · GET /api/teacher/onboarding/grupo · si la materia es de un curso del instituto', () => {
  const leer = (q = '?teacherProgramId=3') => GET(new Request(`http://x.test/api${q}`))
  beforeEach(() => {
    m.disponibles.mockReset().mockResolvedValue(true)
    m.cursos.mockReset().mockResolvedValue([{ id: 1, programaId: 40 }])
    m.sql.mockReset().mockResolvedValue([{ programa_compartido_id: 40 }])
  })

  it('el programa de la materia tiene un curso suyo abierto: true, sin escribir', async () => {
    expect(await (await leer()).json()).toEqual({ cursoDelInstituto: true })
    expect(m.cursos).toHaveBeenCalledWith('docente-1')
    expect(m.sql.mock.calls[0].slice(1)).toEqual([3, 'docente-1'])
    expect(m.asegurar).not.toHaveBeenCalled()
  })

  it('otro programa, materia sin programa o ajena: false', async () => {
    for (const filas of [[{ programa_compartido_id: 41 }], [{ programa_compartido_id: null }], []]) {
      m.sql.mockResolvedValue(filas)
      expect(await (await leer()).json()).toEqual({ cursoDelInstituto: false })
    }
  })

  it('sin cursos (o apagados): false sin consultar la materia', async () => {
    m.cursos.mockResolvedValue([])
    expect(await (await leer()).json()).toEqual({ cursoDelInstituto: false })
    m.disponibles.mockResolvedValue(false)
    expect(await (await leer()).json()).toEqual({ cursoDelInstituto: false })
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('si la lectura falla: false (la app queda como antes)', async () => {
    m.sql.mockRejectedValue(new Error('no existe la columna'))
    expect(await (await leer()).json()).toEqual({ cursoDelInstituto: false })
  })

  it('sin docente 403; materia inválida 400', async () => {
    expect((await leer('?teacherProgramId=x')).status).toBe(400)
    m.docente = null
    expect((await leer()).status).toBe(403)
  })
})

/** L28 · Antes de confirmar, el diálogo necesita lo que diría el POST (el 402) y si el grupo nuevo recibiría por link. */
describe('L28 · GET /api/teacher/onboarding/grupo · el grupo que se crearía', () => {
  const leer = async () => (await GET(new Request('http://x.test/api?teacherProgramId=3'))).json()
  const bloqueo = (error: string) => new Response(JSON.stringify({ error }), { status: 402 })
  beforeEach(() => {
    m.disponibles.mockReset().mockResolvedValue(false)
    m.lugares.mockReset().mockResolvedValue({ porGrupo: new Map(), porCodigo: new Map([[8, 3]]) })
    m.resumen.mockReset().mockResolvedValue({ estado: 'gratis', tipo: 'aula', modalidad: 'curso' })
  })

  it('plan gratis con otro curso que ya tiene alumnos: el nuevo no recibe por link', async () => {
    expect(await leer()).toEqual({ cursoDelInstituto: false, recibePorLink: false })
    expect(m.asegurar).not.toHaveBeenCalled()
  })

  it('sin otro curso con alumnos, con plan pago o particular: recibe (no se manda el campo)', async () => {
    m.lugares.mockResolvedValue({ porGrupo: new Map(), porCodigo: new Map() })
    expect(await leer()).toEqual({ cursoDelInstituto: false })
    m.lugares.mockResolvedValue({ porGrupo: new Map(), porCodigo: new Map([[8, 3]]) })
    for (const plan of [{ estado: 'activo', tipo: 'aula', modalidad: 'curso' }, { estado: 'gratis', tipo: 'aula', modalidad: 'particular' }]) {
      m.resumen.mockResolvedValue(plan)
      expect(await leer()).toEqual({ cursoDelInstituto: false })
    }
  })

  it('cupo de cursos lleno: el mismo texto que daría el POST', async () => {
    m.bloqueoGrupo = bloqueo('Ya usaste todos los cursos de tu plan.')
    expect(await leer()).toEqual({ cursoDelInstituto: false, bloqueo: 'Ya usaste todos los cursos de tu plan.' })
  })

  it('plan vencido: el texto, también con el grupo ya creado; el cupo de cursos no se mira si ya existe', async () => {
    m.abierto.mockResolvedValue({ materia: { id: 3, subject_name: 'M' }, grupo: { id: 5 } })
    m.bloqueoGrupo = bloqueo('cupo')
    expect(await leer()).toEqual({ cursoDelInstituto: false })
    m.bloqueoGenerar = bloqueo('Tu plan venció.')
    expect(await leer()).toEqual({ cursoDelInstituto: false, bloqueo: 'Tu plan venció.' })
  })

  it('materia ajena: nada; si la lectura del plan falla, como antes', async () => {
    m.abierto.mockResolvedValue({ materia: null, grupo: null })
    expect(await leer()).toEqual({ cursoDelInstituto: false })
    m.abierto.mockResolvedValue({ materia: { id: 3, subject_name: 'M' }, grupo: null })
    m.resumen.mockRejectedValue(new Error('caída'))
    expect(await leer()).toEqual({ cursoDelInstituto: false })
  })
})

