import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * L11-3 · El puente, con la ruta y lib/materia-del-programa-server.ts de verdad. La base es falsa y aplica las condiciones QUE DICE
 * el SQL que le llega: sacar el filtro de dueña, de curso abierto o de membresía hace fallar estos casos.
 */
const m = vi.hoisted(() => ({
  sql: vi.fn(),
  transaction: vi.fn(),
  viewer: vi.fn(),
  cursos: vi.fn(),
  la080: vi.fn(),
  programa: vi.fn(),
  materia: vi.fn(),
  hito: vi.fn(),
  capturar: vi.fn(),
}))
vi.mock('@/lib/db', () => ({ sql: Object.assign(m.sql, { transaction: m.transaction }) }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.viewer }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.cursos }))
vi.mock('@/lib/programas-compartidos-banco-server', () => ({ tieneLa080: m.la080 }))
vi.mock('@/lib/programas-compartidos-server', () => ({ obtenerPrograma: m.programa }))
vi.mock('@/lib/subjects', () => ({ upsertTeacherSubject: m.materia }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues: m.hito }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.capturar }))

import { POST } from './route'
import { programasConPuenteAArmar } from '@/lib/materia-del-programa-server'

const PROGRAMA = {
  id: 5,
  nombre: 'Programa Ficticio',
  carrera: 'Carrera Ficticia',
  anio: 2,
  nivel: 'Superior',
  perfil: null,
  temario: [{ name: 'Unidad 1', topics: [{ name: 'Límites' }] }],
}
let curso = { id: 4, docente: 'doc', institucion: 1, programa: 5, cerrado: false }
let miembros: Record<string, { institucion: number; rol: string }> = {}
let portalActivo = true
let materias: { id: number; user: string; personal: boolean; programa: number; unidades: string }[] = []

const esMiembro = (t: string, user: unknown, institucion: number) => {
  const x = miembros[String(user)]
  if (!t.includes('miembros_institucion')) return true
  return Boolean(x && x.institucion === institucion && (!t.includes('m.rol IN') || t.includes(`'${x.rol}'`)))
}

function ejecutar(t: string, v: unknown[]): unknown[] {
  if (t.includes('FROM cursos_institucion c')) {
    const [id, docente] = v
    if (id !== curso.id) return []
    if (t.includes('c.docente_id =') && docente !== curso.docente) return []
    if (t.includes('c.cerrado_el IS NULL') && curso.cerrado) return []
    if (!esMiembro(t, docente, curso.institucion)) return []
    if (t.includes('i.portal_activo = TRUE') && !portalActivo) return []
    return [{ programa_id: curso.programa }]
  }
  if (t.includes('FROM miembros_institucion m')) {
    if (!esMiembro(t, v[0], 1) || (t.includes('i.portal_activo = TRUE') && !portalActivo)) return []
    return [{ id: PROGRAMA.id }]
  }
  if (t.includes('pg_advisory_xact_lock')) return []
  if (t.includes('INSERT INTO teacher_programs')) {
    const user = String(v[0])
    const programa = v.at(-1) as number
    if (t.includes('WHERE NOT EXISTS') && materias.some((x) => x.user === user && !x.personal && x.programa === programa)) return []
    const id = 100 + materias.length
    materias.push({ id, user, personal: !/\bFALSE\b/.test(t), programa, unidades: String(v.find((x) => String(x).startsWith('['))) })
    return [{ id }]
  }
  if (t.includes('SELECT id FROM teacher_programs')) {
    return materias.filter((x) => x.user === v[0] && !x.personal && x.programa === v[1]).map((x) => ({ id: x.id }))
  }
  return []
}

const pedir = (id = '4') => POST(new Request('http://x', { method: 'POST' }), { params: Promise.resolve({ id }) })

beforeEach(() => {
  vi.clearAllMocks()
  vi.unstubAllEnvs()
  vi.stubEnv('MAESTRIA_BANCO_DEL_PROGRAMA', '1')
  vi.stubEnv('MAESTRIA_BANCO_EN_ARMAR', '1')
  curso = { id: 4, docente: 'doc', institucion: 1, programa: 5, cerrado: false }
  miembros = { doc: { institucion: 1, rol: 'docente' } }
  portalActivo = true
  materias = []
  m.viewer.mockResolvedValue({ id: 'doc', email: 'doc@example.test' })
  m.cursos.mockResolvedValue(true)
  m.la080.mockResolvedValue(true)
  m.programa.mockResolvedValue(PROGRAMA)
  m.materia.mockResolvedValue(undefined)
  m.sql.mockImplementation((partes: TemplateStringsArray, ...v: unknown[]) => {
    const t = partes.join('?')
    // Las sentencias de una transacción se ejecutan dentro de ella, en orden.
    const perezosa = { t, v, then: (ok: (x: unknown) => unknown, mal?: (e: unknown) => unknown) => Promise.resolve(ejecutar(t, v)).then(ok, mal) }
    return perezosa
  })
  m.transaction.mockImplementation(async (lista: { t: string; v: unknown[] }[]) => lista.map((s) => ejecutar(s.t, s.v)))
})

describe('POST /api/teacher/institucion/cursos/[id]/materia (L11-3)', () => {
  it('crea una materia de la docente (personal = FALSE) con el temario del programa', async () => {
    const res = await pedir()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ materiaId: 100 })
    expect(materias).toHaveLength(1)
    expect(materias[0]).toMatchObject({ user: 'doc', personal: false, programa: 5 })
    expect(materias[0].unidades).toContain('Límites')
    expect(m.materia).toHaveBeenCalledTimes(1)
    expect(m.hito).toHaveBeenCalledWith('doc', 'primera_materia')
  })

  it('dos clics no duplican: devuelve la misma materia, con candado por cuenta en la misma transacción', async () => {
    const [a, b] = [await (await pedir()).json(), await (await pedir()).json()]
    expect(b).toEqual(a)
    expect(materias).toHaveLength(1)
    expect(m.materia).toHaveBeenCalledTimes(1)
    expect(m.transaction.mock.calls[0][0][0].t).toContain('pg_advisory_xact_lock')
  })

  it.each([
    ['un curso ajeno', () => (curso.docente = 'otra')],
    ['un curso cerrado', () => (curso.cerrado = true)],
    ['quien ya no es miembro', () => (miembros = {})],
    ['miembro de otro instituto', () => (miembros = { doc: { institucion: 2, rol: 'docente' } })],
    ['el portal apagado', () => (portalActivo = false)],
    ['sin MAESTRIA_BANCO_DEL_PROGRAMA', () => vi.stubEnv('MAESTRIA_BANCO_DEL_PROGRAMA', '')],
    ['sin MAESTRIA_BANCO_EN_ARMAR', () => vi.stubEnv('MAESTRIA_BANCO_EN_ARMAR', '')],
    ['sin la 080', () => m.la080.mockResolvedValue(false)],
    ['sin los cursos del instituto', () => m.cursos.mockResolvedValue(false)],
    ['un programa que no está', () => m.programa.mockResolvedValue(null)],
  ])('%s: 404 y no crea nada', async (_caso, preparar) => {
    preparar()
    expect((await pedir()).status).toBe(404)
    expect(materias).toEqual([])
  })

  it('un id que no es un número: 404', async () => {
    expect((await pedir('abc')).status).toBe(404)
  })

  it('quien no es docente: 401', async () => {
    m.viewer.mockResolvedValue(null)
    expect((await pedir()).status).toBe(401)
    expect(materias).toEqual([])
  })

  it('C334: no mira el plan (lo institucional no toca planes ni cupos): crea la materia sin leer lib/planes', async () => {
    const fuente = readFileSync(join(process.cwd(), 'app/api/teacher/institucion/cursos/[id]/materia/route.ts'), 'utf8')
    expect(fuente).not.toMatch(/lib\/planes/)
    expect((await pedir()).status).toBe(200)
    expect(materias).toHaveLength(1)
  })

  it.each([
    ['las válvulas de los cursos', () => m.cursos.mockRejectedValue(new Error('x'))],
    ['la lectura de la sesión', () => m.viewer.mockRejectedValue(new Error('x'))],
  ])('si falla %s: 500 con texto y va a Sentry', async (_caso, preparar) => {
    preparar()
    const res = await pedir()
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'No pudimos preparar la materia. Probá de nuevo.' })
    expect(m.capturar).toHaveBeenCalledTimes(1)
  })

  it('si la base falla: 500 y va a Sentry', async () => {
    m.transaction.mockRejectedValue(new Error('x'))
    expect((await pedir()).status).toBe(500)
    expect(m.capturar).toHaveBeenCalledTimes(1)
  })
})

describe('programasConPuenteAArmar (L11-3): qué cursos muestran el botón', () => {
  it('con todo prendido, los programas del instituto', async () => {
    expect(await programasConPuenteAArmar('doc')).toEqual([5])
  })

  it.each(['MAESTRIA_BANCO_DEL_PROGRAMA', 'MAESTRIA_BANCO_EN_ARMAR'])('sin %s: ninguno, y sin consultar', async (llave) => {
    vi.stubEnv(llave, '')
    expect(await programasConPuenteAArmar('doc')).toEqual([])
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('sin la 080, sin portal o sin ser miembro: ninguno', async () => {
    m.la080.mockResolvedValue(false)
    expect(await programasConPuenteAArmar('doc')).toEqual([])
    m.la080.mockResolvedValue(true)
    portalActivo = false
    expect(await programasConPuenteAArmar('doc')).toEqual([])
    portalActivo = true
    miembros = {}
    expect(await programasConPuenteAArmar('doc')).toEqual([])
  })

  it('si la lectura falla: ninguno (la página sale igual) y va a Sentry', async () => {
    m.sql.mockImplementation(() => Promise.reject(new Error('x')))
    expect(await programasConPuenteAArmar('doc')).toEqual([])
    expect(m.capturar).toHaveBeenCalledTimes(1)
  })
})
