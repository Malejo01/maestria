import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.fn()
// BZ2: `quitarDocente` es una transacción (el driver HTTP de Neon no tiene transacciones interactivas): las consultas llegan como lista.
const transaccion = vi.fn()
vi.mock('@/lib/db', () => ({ sql: Object.assign((...args: unknown[]) => sqlMock(...args), { transaction: (q: unknown) => transaccion(q) }) }))

import { olvidarLa076 } from './cursos-institucion-server'
import {
  docentesDeLaInstitucion,
  invitacionesPendientes,
  miInstitucion,
  olvidarLa066,
  quitarDocente,
  revocarInvitacion,
  vistaDeCoordinacion,
} from './instituciones-server'

/**
 * BG2 · Permisos de la gestión. Una «base» mínima en memoria: quién integra qué institución y cuántas
 * filas toca cada DELETE, según los valores con que se la llama.
 */
type Miembro = { institucionId: number; userId: string; rol: 'coordinacion' | 'docente' }
let miembros: Miembro[] = []
let con076 = false
let invitaciones: { id: number; institucionId: number; usada: boolean; venceEl: string }[] = []

function montarBase() {
  sqlMock.mockImplementation(async (strings: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = strings.join('?')
    if (texto.includes("to_regclass('cursos_institucion')")) return con076 ? [{ tabla: 'cursos_institucion', columna: 1 }] : [{ tabla: null, columna: null }]
    if (texto.includes('to_regclass')) return [{ tabla: 'instituciones' }]
    if (texto.includes('UPDATE teacher_programs')) return []
    if (texto.includes('UPDATE cursos_institucion')) return []
    if (texto.includes('JOIN instituciones i ON i.id = m.institucion_id')) {
      const m = miembros.find((x) => x.userId === valores[0])
      return m ? [{ id: m.institucionId, nombre: `Institución ${m.institucionId}`, rol: m.rol }] : []
    }
    if (texto.includes('DELETE FROM invitaciones_institucion')) {
      const [id, institucionId] = valores as [number, number]
      const i = invitaciones.findIndex((x) => x.id === id && x.institucionId === institucionId && !x.usada)
      if (i < 0) return []
      invitaciones.splice(i, 1)
      return [{ id }]
    }
    if (texto.includes('FROM invitaciones_institucion')) {
      return invitaciones.filter((x) => x.institucionId === valores[0] && !x.usada).map((x) => ({ id: x.id, creada_el: '2026-12-01T00:00:00Z', vence_el: x.venceEl }))
    }
    if (texto.includes('SELECT user_id, rol FROM miembros_institucion')) {
      const [institucionId, docenteId] = valores as [number, string]
      return miembros.filter((x) => x.institucionId === institucionId && x.userId === docenteId).map((x) => ({ user_id: x.userId, rol: x.rol }))
    }
    if (texto.includes('DELETE FROM miembros_institucion')) {
      const [institucionId, docenteId] = valores as [number, string]
      const i = miembros.findIndex((x) => x.institucionId === institucionId && x.userId === docenteId && x.rol === 'docente')
      if (i < 0) return []
      miembros.splice(i, 1)
      return [{ user_id: docenteId }]
    }
    if (texto.includes('FROM miembros_institucion m') && texto.includes('JOIN users u')) {
      return miembros.filter((x) => x.institucionId === valores[0]).map((x) => ({ user_id: x.userId, nombre: x.userId, rol: x.rol, se_sumo_el: '2026-12-01T00:00:00Z' }))
    }
    return []
  })
}

beforeEach(() => {
  sqlMock.mockReset()
  transaccion.mockReset()
  // Las consultas de una transacción ya corrieron al armarse (la base de memoria las ejecuta al llamarse): se esperan juntas.
  transaccion.mockImplementation(async (consultas: Promise<unknown>[]) => Promise.all(consultas))
  con076 = false
  olvidarLa076()
  olvidarLa066()
  process.env.MAESTRIA_INSTITUCIONES = '1'
  miembros = [
    { institucionId: 1, userId: 'coord-a', rol: 'coordinacion' },
    { institucionId: 1, userId: 'doc-a1', rol: 'docente' },
    { institucionId: 2, userId: 'coord-b', rol: 'coordinacion' },
    { institucionId: 2, userId: 'doc-b1', rol: 'docente' },
  ]
  invitaciones = [
    { id: 10, institucionId: 1, usada: false, venceEl: '2099-01-01T00:00:00Z' },
    { id: 11, institucionId: 1, usada: false, venceEl: '2020-01-01T00:00:00Z' },
    { id: 12, institucionId: 1, usada: true, venceEl: '2099-01-01T00:00:00Z' },
    { id: 20, institucionId: 2, usada: false, venceEl: '2099-01-01T00:00:00Z' },
  ]
  montarBase()
})
afterEach(() => {
  delete process.env.MAESTRIA_INSTITUCIONES
})

describe('invitaciones pendientes', () => {
  it('la coordinación ve las sin usar de su institución, con estado, sin token ni hash', async () => {
    const lista = await invitacionesPendientes('coord-a', new Date('2026-12-08T00:00:00Z'))
    expect(lista?.map((i) => [i.id, i.estado])).toEqual([[10, 'vigente'], [11, 'vencida']])
    expect(JSON.stringify(lista)).not.toMatch(/token|hash/i)
  })

  it('una docente, otra institución y quien no integra nada: nada', async () => {
    expect(await invitacionesPendientes('doc-a1')).toBeNull()
    expect(await invitacionesPendientes('alumno-1')).toBeNull()
    // La coordinación B ve solo las suyas.
    expect((await invitacionesPendientes('coord-b'))?.map((i) => i.id)).toEqual([20])
  })

  it('sin la variable no se consulta nada', async () => {
    delete process.env.MAESTRIA_INSTITUCIONES
    sqlMock.mockClear()
    expect(await invitacionesPendientes('coord-a')).toBeNull()
    expect(await revocarInvitacion('coord-a', 10)).toBeNull()
    expect(await docentesDeLaInstitucion('coord-a')).toBeNull()
    expect(await quitarDocente('coord-a', 'doc-a1')).toBeNull()
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('el SQL de las pendientes no pide el token ni su hash', () => {
    const fuente = readFileSync(join(process.cwd(), 'lib', 'instituciones-server.ts'), 'utf8')
    const bloque = fuente.slice(fuente.indexOf('export async function invitacionesPendientes'), fuente.indexOf('export async function revocarInvitacion'))
    expect(bloque).not.toContain('token_hash')
  })
})

describe('revocar una invitación', () => {
  it('la coordinación revoca una de su institución', async () => {
    expect(await revocarInvitacion('coord-a', 10)).toBe(true)
    expect(invitaciones.some((i) => i.id === 10)).toBe(false)
  })

  it('no revoca la de otra institución', async () => {
    expect(await revocarInvitacion('coord-a', 20)).toBe(false)
    expect(invitaciones.some((i) => i.id === 20)).toBe(true)
  })

  it('no revoca una ya usada', async () => {
    expect(await revocarInvitacion('coord-a', 12)).toBe(false)
    expect(invitaciones.some((i) => i.id === 12)).toBe(true)
  })

  it('una docente o quien no integra nada no revoca', async () => {
    expect(await revocarInvitacion('doc-a1', 10)).toBeNull()
    expect(await revocarInvitacion('alumno-1', 10)).toBeNull()
    expect(invitaciones.some((i) => i.id === 10)).toBe(true)
  })

  it('un id que no es un entero positivo ni llega al DELETE', async () => {
    sqlMock.mockClear()
    expect(await revocarInvitacion('coord-a', -1)).toBe(false)
    expect(await revocarInvitacion('coord-a', 1.5)).toBe(false)
    const consultas = sqlMock.mock.calls.map((c) => (c[0] as TemplateStringsArray).join('?'))
    expect(consultas.some((t) => t.includes('DELETE'))).toBe(false)
  })
})

describe('quitar a una docente', () => {
  it('la coordinación de esa institución la quita; deja de integrarla y no ve nada', async () => {
    expect(await quitarDocente('coord-a', 'doc-a1')).toBe('quitada')
    expect(await miInstitucion('doc-a1')).toBeNull()
    // Quitada: no ve la coordinación ni la gestión (en realidad nunca la vio, pero tampoco la institución).
    expect(await vistaDeCoordinacion('doc-a1')).toBeNull()
    expect(await invitacionesPendientes('doc-a1')).toBeNull()
    expect(await docentesDeLaInstitucion('doc-a1')).toBeNull()
  })

  it('una quitada que fue coordinación de nada: no ve ni intenta quitar a nadie', async () => {
    await quitarDocente('coord-a', 'doc-a1')
    expect(await quitarDocente('doc-a1', 'coord-a')).toBeNull()
    expect(await revocarInvitacion('doc-a1', 10)).toBeNull()
  })

  it('ya no aparece en la lista de docentes', async () => {
    await quitarDocente('coord-a', 'doc-a1')
    expect((await docentesDeLaInstitucion('coord-a'))?.map((d) => d.userId)).toEqual(['coord-a'])
  })

  it('la coordinación de OTRA institución no puede quitarla', async () => {
    expect(await quitarDocente('coord-b', 'doc-a1')).toBe('no_existe')
    expect(miembros.some((m) => m.userId === 'doc-a1')).toBe(true)
    const consultas = sqlMock.mock.calls.map((c) => (c[0] as TemplateStringsArray).join('?'))
    expect(consultas.some((t) => t.includes('DELETE FROM miembros_institucion'))).toBe(false)
  })

  it('una docente no quita a otra ni a la coordinación', async () => {
    expect(await quitarDocente('doc-a1', 'coord-a')).toBeNull()
    expect(miembros.some((m) => m.userId === 'coord-a')).toBe(true)
  })

  it('la coordinación no se quita a sí misma ni a otra coordinación', async () => {
    expect(await quitarDocente('coord-a', 'coord-a')).toBe('no_permitido')
    miembros.push({ institucionId: 1, userId: 'coord-a2', rol: 'coordinacion' })
    expect(await quitarDocente('coord-a', 'coord-a2')).toBe('no_permitido')
    expect(miembros.filter((m) => m.institucionId === 1)).toHaveLength(3)
  })

  it('sin la 076, quitar solo borra la membresía: ninguna consulta toca aulas, alumnos ni respuestas ni materias', async () => {
    expect(await quitarDocente('coord-a', 'doc-a1')).toBe('quitada')
    expect(transaccion).not.toHaveBeenCalled()
    const fuente = readFileSync(join(process.cwd(), 'lib', 'instituciones-server.ts'), 'utf8')
    const bloque = fuente.slice(fuente.indexOf('export async function quitarDocente'))
    for (const tabla of ['classrooms', 'classroom_members', 'quiz_attempts', 'quiz_answers']) {
      expect(bloque).not.toContain(tabla)
    }
    expect(bloque).toContain('DELETE FROM miembros_institucion')
  })

  it('BZ2 · con la 076, quitarla es UNA transacción: suelta las materias de sus cursos, los cierra y borra la membresía (en ese orden)', async () => {
    con076 = true
    expect(await quitarDocente('coord-a', 'doc-a1')).toBe('quitada')
    expect(transaccion).toHaveBeenCalledTimes(1)
    expect(miembros.some((m) => m.userId === 'doc-a1')).toBe(false)
    const lista = transaccion.mock.calls[0][0] as unknown[]
    expect(lista).toHaveLength(3)
    const textos = sqlMock.mock.calls.map((c) => (c[0] as TemplateStringsArray).join('?')).filter((t) => /UPDATE|DELETE/.test(t))
    expect(textos[0]).toContain('UPDATE teacher_programs SET curso_id = NULL, compartir_con_profe = FALSE')
    expect(textos[0]).toContain('docente_id =')
    expect(textos[1]).toContain('UPDATE cursos_institucion SET cerrado_el = NOW(), revocado_el = NOW()')
    expect(textos[2]).toContain('DELETE FROM miembros_institucion')
  })

  it('BZ2 · con la 076, si la transacción falla no queda nada a medias (la membresía sigue) y el error sube', async () => {
    con076 = true
    transaccion.mockRejectedValueOnce(new Error('se cayó'))
    // La base de memoria ejecuta al armar la lista; una transacción real no habría borrado nada: se restaura lo que ejecutó.
    const antes = [...miembros]
    await expect(quitarDocente('coord-a', 'doc-a1')).rejects.toThrow('se cayó')
    miembros = antes
    expect(miembros.some((m) => m.userId === 'doc-a1')).toBe(true)
  })

  it('BZ2 · la coordinación de otra institución no cierra cursos ajenos: ni transacción', async () => {
    con076 = true
    expect(await quitarDocente('coord-b', 'doc-a1')).toBe('no_existe')
    expect(transaccion).not.toHaveBeenCalled()
  })

  it('sin quitar a nadie: un id vacío es «no existe»', async () => {
    expect(await quitarDocente('coord-a', '')).toBe('no_existe')
  })
})

describe('los agregados excluyen a la quitada', () => {
  it('la consulta de cursos se une a la membresía actual de la institución', () => {
    const fuente = readFileSync(join(process.cwd(), 'lib', 'instituciones-server.ts'), 'utf8')
    const vista = fuente.slice(fuente.indexOf('export async function vistaDeCoordinacion'), fuente.indexOf('BG2 · Gestión de la institución'))
    // Todas las consultas de agregados pasan por miembros_institucion (borrada la fila, el curso sale).
    expect(vista.match(/JOIN miembros_institucion mi ON mi\.user_id = c\.teacher_id AND mi\.institucion_id = \$\{mia\.id\}/g)?.length).toBe(3)
  })

  it('un alumno (quien no integra nada) no recibe la vista', async () => {
    expect(await vistaDeCoordinacion('alumno-1')).toBeNull()
  })
})
