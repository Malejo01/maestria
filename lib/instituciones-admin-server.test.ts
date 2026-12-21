import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.fn()
vi.mock('@/lib/db', () => ({ sql: (...args: unknown[]) => sqlMock(...args) }))

const cursosOk = vi.hoisted(() => ({ disponibles: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: cursosOk.disponibles }))

import {
  crearInvitacionDelAdmin,
  cursosDeLasDocentes,
  docentesDelInstituto,
  invitacionesDelInstituto,
  revocarInvitacionDelInstituto,
} from './instituciones-admin-server'
import { olvidarLa066 } from './instituciones-server'
import { hashDelToken } from './instituciones'

const FUENTE = readFileSync(join(__dirname, 'instituciones-admin-server.ts'), 'utf8')
const SIN_COMENTARIOS = FUENTE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

/** Los textos de las consultas que se hicieron (sin la de la válvula). */
const consultas = () =>
  sqlMock.mock.calls.map((c) => (c[0] as TemplateStringsArray).join('?')).filter((t) => !t.includes('to_regclass'))
const valores = () => sqlMock.mock.calls.filter((c) => !(c[0] as TemplateStringsArray).join('?').includes('to_regclass')).map((c) => c.slice(1))

function responder(r: { existe?: number; creada?: number; filas?: unknown[] }) {
  sqlMock.mockImplementation(async (strings: TemplateStringsArray) => {
    const t = strings.join('?')
    if (t.includes('to_regclass')) return [{ tabla: 'instituciones' }]
    if (t.includes('WITH instituto')) return [{ existe: r.existe ?? 1, creada: r.creada ?? 1 }]
    return r.filas ?? []
  })
}

beforeEach(() => {
  sqlMock.mockReset()
  cursosOk.disponibles.mockReset()
  cursosOk.disponibles.mockResolvedValue(true)
  olvidarLa066()
  process.env.MAESTRIA_INSTITUCIONES = '1'
})
afterEach(() => {
  delete process.env.MAESTRIA_INSTITUCIONES
})

describe('apagado', () => {
  it('sin la variable ninguna función consulta nada', async () => {
    delete process.env.MAESTRIA_INSTITUCIONES
    responder({})
    expect(await crearInvitacionDelAdmin(1, 'a')).toEqual({ ok: false, motivo: 'apagado' })
    expect(await invitacionesDelInstituto(1)).toBeNull()
    expect(await revocarInvitacionDelInstituto(1, 2)).toBeNull()
    expect(await docentesDelInstituto(1)).toBeNull()
    expect(sqlMock).not.toHaveBeenCalled()
  })
})

describe('crearInvitacionDelAdmin', () => {
  it('vence a los 7 días, guarda solo el hash y deja al admin como creador', async () => {
    responder({})
    const ahora = new Date('2026-12-21T12:00:00Z')
    const r = await crearInvitacionDelAdmin(5, 'admin-1', ahora)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.venceEl.toISOString()).toBe('2026-12-28T12:00:00.000Z')
    const v = valores()[0]
    expect(v).toContain(hashDelToken(r.token))
    expect(v).not.toContain(r.token)
    expect(v).toContain('admin-1')
    expect(v).toContain('2026-12-28T12:00:00.000Z')
  })

  it('el tope cuenta solo las vigentes de ese instituto, y el slug se exige en la misma sentencia', async () => {
    responder({})
    await crearInvitacionDelAdmin(5, 'admin-1')
    const q = consultas()[0]
    expect(q).toMatch(/institucion_id = \?\s+AND usada_el IS NULL AND vence_el > NOW\(\)/)
    expect(q).toMatch(/slug IS NOT NULL/)
    expect(q).toMatch(/v\.n < \?/)
    expect(valores()[0]).toContain(20)
  })

  it('un instituto sin slug (o inexistente) no recibe invitaciones', async () => {
    responder({ existe: 0, creada: 0 })
    expect(await crearInvitacionDelAdmin(5, 'a')).toEqual({ ok: false, motivo: 'no_existe' })
  })

  it('con 20 vigentes: tope', async () => {
    responder({ existe: 1, creada: 0 })
    expect(await crearInvitacionDelAdmin(5, 'a')).toEqual({ ok: false, motivo: 'tope' })
  })
})

describe('invitacionesDelInstituto', () => {
  it('lista las sin usar con su estado y nunca el hash', async () => {
    responder({
      filas: [
        { id: 1, creada_el: '2026-12-20T10:00:00Z', vence_el: '2026-12-27T10:00:00Z' },
        { id: 2, creada_el: '2026-12-01T10:00:00Z', vence_el: '2026-12-08T10:00:00Z' },
      ],
    })
    const r = await invitacionesDelInstituto(5, new Date('2026-12-21T00:00:00Z'))
    expect(r?.map((i) => [i.id, i.estado])).toEqual([[1, 'vigente'], [2, 'vencida']])
    expect(JSON.stringify(r)).not.toMatch(/hash/i)
    expect(consultas()[0]).toMatch(/usada_el IS NULL/)
    expect(consultas()[0]).not.toMatch(/token_hash/)
  })
})

describe('revocarInvitacionDelInstituto', () => {
  it('no toca una usada ni una de otro instituto: lo exige la sentencia', async () => {
    responder({ filas: [{ id: 3 }] })
    expect(await revocarInvitacionDelInstituto(5, 3)).toBe(true)
    const q = consultas()[0]
    expect(q).toMatch(/DELETE FROM invitaciones_institucion/)
    expect(q).toMatch(/id = \? AND institucion_id = \? AND usada_el IS NULL/)
    expect(q).toMatch(/EXISTS \(SELECT 1 FROM instituciones WHERE id = \? AND slug IS NOT NULL\)/)
    expect(valores()[0]).toEqual([3, 5, 5])
  })

  it('false si no borró nada, y un id inválido ni consulta', async () => {
    responder({ filas: [] })
    expect(await revocarInvitacionDelInstituto(5, 3)).toBe(false)
    sqlMock.mockClear()
    expect(await revocarInvitacionDelInstituto(5, 0)).toBe(false)
    expect(consultas()).toEqual([])
  })
})

describe('docentesDelInstituto', () => {
  it('devuelve nombre, rol y fecha, sin nada de cursos, alumnos ni resultados', async () => {
    responder({ filas: [{ user_id: 'u1', nombre: 'Docente Uno', rol: 'docente', se_sumo_el: '2026-12-20T10:00:00Z' }] })
    const r = await docentesDelInstituto(5)
    expect(r).toEqual([{ userId: 'u1', nombre: 'Docente Uno', rol: 'docente', seSumoEl: new Date('2026-12-20T10:00:00Z') }])
    expect(consultas()[0]).toMatch(/institucion_id = \?/)
  })
})

describe('guardias sobre la fuente', () => {
  it('no nombra cursos, programas, resultados ni alumnos', () => {
    // CY2: cursos_institucion y teacher_programs aparecen solo dentro de `cursosDeLasDocentes`, y nunca nombres de alumnas.
    const sinCursos = SIN_COMENTARIOS.split('export interface CursosDeUnaDocente')[0]
    expect(sinCursos).not.toMatch(/cursos_institucion|teacher_programs|autodidacta_resultados|classroom_members|quiz_attempts/)
    const soloCursos = SIN_COMENTARIOS.split('export async function cursosDeLasDocentes')[1].split('\n}\n')[0]
    expect(soloCursos).not.toMatch(/autodidacta_resultados|classroom_members|quiz_attempts|\bunits\b|\bu\.name|\bu\.email|users\.name/)
  })
  it('CY2: la consulta de cursos es una sola, filtra por instituto y por cursos abiertos, y solo cuenta', () => {
    const f = SIN_COMENTARIOS.split('export async function cursosDeLasDocentes')[1].split('\n}\n')[0]
    expect((f.match(/await sql`/g) ?? []).length).toBe(1)
    expect(f).toMatch(/c\.institucion_id = \$\{institucionId\} AND c\.cerrado_el IS NULL/)
    expect(f).toMatch(/GROUP BY c\.docente_id/)
    expect(f).toMatch(/t\.compartir_con_profe = TRUE AND \(t\.retirado_en IS NULL OR t\.compartido_en > t\.retirado_en\)/)
    expect(f).toMatch(/t\.consentimiento_version = \$\{CONSENTIMIENTO_CURSO_VERSION\}/)
    expect(f).not.toMatch(/SELECT[^;]*\bu\.(name|email)/)
  })
  it('el único token_hash que aparece es el del INSERT', () => {
    // CY2: fuera de `cursosDeLasDocentes` (que solo pregunta si el link está vigente, sin leer el hash).
    const apariciones = SIN_COMENTARIOS.split('export interface CursosDeUnaDocente')[0].match(/token_hash/g) ?? []
    expect(apariciones).toHaveLength(1)
    expect(SIN_COMENTARIOS).toMatch(/INSERT INTO invitaciones_institucion \(institucion_id, token_hash/)
  })
})

describe('cursosDeLasDocentes (CY2)', () => {
  it('sin las llaves o migraciones devuelve null sin consultar', async () => {
    cursosOk.disponibles.mockResolvedValue(false)
    expect(await cursosDeLasDocentes(5)).toBeNull()
    expect(sqlMock).not.toHaveBeenCalled()
  })
  it('devuelve solo conteos por docente, con una sola consulta filtrada por instituto', async () => {
    responder({ filas: [{ user_id: 'u1', abiertos: 2, con_link_vigente: 1, se_sumaron: '5', comparten: 3 }] })
    expect(await cursosDeLasDocentes(5)).toEqual([{ userId: 'u1', abiertos: 2, conLinkVigente: 1, seSumaron: 5, comparten: 3 }])
    expect(consultas()).toHaveLength(1)
    expect(valores()[0]).toContain(5)
  })
  it('sin la 076 (tabla o columna que falta) devuelve sin_migracion', async () => {
    sqlMock.mockRejectedValue(Object.assign(new Error('relation "cursos_institucion" does not exist'), { code: '42P01' }))
    expect(await cursosDeLasDocentes(5)).toBe('sin_migracion')
  })
  it('cualquier otro error se propaga', async () => {
    sqlMock.mockRejectedValue(new Error('base caída'))
    await expect(cursosDeLasDocentes(5)).rejects.toThrow('base caída')
  })
})
