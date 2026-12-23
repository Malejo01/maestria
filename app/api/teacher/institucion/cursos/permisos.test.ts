import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * E11 · Quién arma un curso del instituto, con la ruta, `getTeacherViewer` y lib/cursos-institucion-server.ts de verdad.
 * Solo se simulan la sesión, las cookies y la base: la base falsa aplica el filtro de rol QUE DICE el SQL que le llega,
 * así que volver a `m.rol = 'docente'` deja afuera a la coordinación y este archivo falla.
 */
const m = vi.hoisted(() => ({ sql: vi.fn(), sesion: null as { user: { id: string; role: string } } | null, cookie: undefined as string | undefined }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/auth', () => ({ auth: async () => m.sesion }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => (m.cookie ? { value: m.cookie } : undefined) }) }))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'invitado', verifyGuestToken: async (v: string | undefined) => v ?? null }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { GET, POST } from './route'

const ROLES: Record<string, string> = { coord: 'DOCENTE', doc: 'DOCENTE', 'doc-otro': 'DOCENTE', alu: 'ALUMNO', inv: 'ALUMNO' }
const MIEMBROS: Record<string, { institucion: number; rol: 'coordinacion' | 'docente' }> = {
  coord: { institucion: 1, rol: 'coordinacion' },
  doc: { institucion: 1, rol: 'docente' },
  'doc-otro': { institucion: 2, rol: 'docente' },
}
const PROGRAMA = { id: 5, institucion: 1, nombre: 'Programa Ficticio', carrera: 'Carrera Ficticia' }
let cursos: { id: number; docente: string; nombre: string }[] = []

/** ¿El SQL deja pasar este rol? Sin filtro de rol en la consulta, pasa cualquiera (y los casos de abajo lo notarían). */
function pasa(t: string, rol: string): boolean {
  const uno = t.match(/m\.rol = '(\w+)'/)
  if (uno) return uno[1] === rol
  const varios = t.match(/m\.rol IN \(([^)]*)\)/)
  return varios ? varios[1].includes(`'${rol}'`) : true
}
const membresia = (t: string, id: unknown) => {
  const x = MIEMBROS[String(id)]
  return x && pasa(t, x.rol) ? x : null
}

async function base(partes: TemplateStringsArray, ...v: unknown[]): Promise<unknown[]> {
  const t = partes.join('?')
  if (t.includes("to_regclass('instituciones')")) return [{ tabla: 'instituciones' }]
  if (t.includes("column_name = 'institucion_id'")) return [{ hay: 1 }]
  if (t.includes("to_regclass('cursos_institucion')")) return [{ tabla: 'cursos_institucion', columna: 1 }]
  if (t.includes('FROM users g')) return [{ id: v[0], name: 'Invitado Ficticio', claimed_by_user_id: null }]
  if (t.includes("COALESCE(role, 'ALUMNO')")) return ROLES[String(v[0])] ? [{ role: ROLES[String(v[0])] }] : []
  if (t.includes('SELECT i.id, i.nombre, m.rol')) {
    const x = MIEMBROS[String(v[0])]
    return x ? [{ id: x.institucion, nombre: 'Instituto Ficticio', rol: x.rol }] : []
  }
  if (t.includes('SELECT i.slug FROM miembros_institucion')) {
    const x = membresia(t, v[0])
    return x && x.institucion === v[1] ? [{ slug: 'ficticio' }] : []
  }
  if (t.includes('INSERT INTO cursos_institucion')) {
    const [nombre, , , docente, institucion, programa] = v
    const x = membresia(t, docente)
    if (!x || x.institucion !== institucion || programa !== PROGRAMA.id || PROGRAMA.institucion !== x.institucion) return []
    cursos.push({ id: cursos.length + 1, docente: String(docente), nombre: String(nombre) })
    return [{ id: cursos.length }]
  }
  if (t.includes('FROM cursos_institucion c') && t.includes('link_vigente')) {
    if (!membresia(t, v[0])) return []
    return cursos.filter((c) => c.docente === v[0]).map((c) => ({ id: c.id, nombre: c.nombre, programa_compartido_id: PROGRAMA.id, programa: PROGRAMA.nombre, creado_el: '2026-12-22T12:00:00.000Z', vence_el: null, link_vigente: true }))
  }
  if (t.includes('SELECT p.id, p.nombre, p.carrera')) {
    const x = membresia(t, v[0])
    return x && x.institucion === PROGRAMA.institucion ? [PROGRAMA] : []
  }
  if (t.includes('COUNT(*)::int AS n FROM cursos_institucion')) return [{ n: 0 }]
  return []
}

const crear = () => POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ nombre: 'Curso Ficticio', programaId: PROGRAMA.id }) }))
const comoCuenta = (id: string) => {
  m.sesion = { user: { id, role: ROLES[id] } }
  m.cookie = undefined
}

beforeEach(() => {
  cursos = []
  m.sql.mockReset()
  m.sql.mockImplementation(base)
  vi.stubEnv('MAESTRIA_INSTITUCIONES', '1')
  vi.stubEnv('MAESTRIA_INSTITUCIONES_CURSOS', '1')
})

describe('E11 · quién arma un curso del instituto', () => {
  it.each(['coord', 'doc'])('%s: lo crea y lo ve en su lista', async (id) => {
    comoCuenta(id)
    expect((await crear()).status).toBe(200)
    const lista = await (await GET()).json()
    expect(lista.cursos.map((c: { nombre: string }) => c.nombre)).toEqual(['Curso Ficticio'])
    expect(lista.programas.map((p: { id: number }) => p.id)).toEqual([PROGRAMA.id])
  })

  it('una docente de otro instituto: 404, sin curso, y no ve el programa', async () => {
    comoCuenta('doc-otro')
    expect((await crear()).status).toBe(404)
    expect(cursos).toEqual([])
    expect((await (await GET()).json()).programas).toEqual([])
  })

  it('un alumno: 401 y sin curso', async () => {
    comoCuenta('alu')
    expect((await crear()).status).toBe(401)
    expect((await GET()).status).toBe(401)
    expect(cursos).toEqual([])
  })

  it('un invitado: 401 y sin curso', async () => {
    m.sesion = null
    m.cookie = 'inv'
    expect((await crear()).status).toBe(401)
    expect((await GET()).status).toBe(401)
    expect(cursos).toEqual([])
  })
})
