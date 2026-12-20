import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * CO1 · PATCH /api/autodidacta/[id] { agregar }: sumar temas escritos. Contra `agregarTemasAMateria` de verdad, con la base
 * simulada: una sola fila que se lee y se escribe, y el registro de cada sentencia.
 */
const { viewer, sqlMock, db, sentencias } = vi.hoisted(() => ({
  viewer: { actual: { id: 'sofia', isGuest: false } as { id: string; isGuest: boolean } | null },
  sqlMock: vi.fn(),
  db: { fila: null as null | { user_id: string; status: string; units: unknown; pedagogy_profile: Record<string, unknown>; programa_compartido_id: string | null; curso_id: string | null }, alLeer: null as null | (() => void) },
  sentencias: [] as string[],
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => viewer.actual }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ tieneLa076: async () => false }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDeLaMateria: async () => null }))
vi.mock('@/lib/portal-materia-server', () => ({ viewerParaMateriaDe: async (v: unknown) => (v ? { viewer: v, portal: null } : null) }))

import { PATCH } from './route'

const unidades = () => [
  { id: 'u1', name: 'Unidad 1', topics: [{ id: 'a', name: 'Límites' }, { id: 'b', name: 'Derivadas' }] },
  { id: 'u2', name: 'Unidad 2', topics: [{ id: 'c', name: 'Integrales' }] },
]
const conId = (id: string) => ({ params: Promise.resolve({ id }) })
const pedir = (cuerpo: unknown) => new Request('http://localhost:3100/api/autodidacta/7', { method: 'PATCH', body: JSON.stringify(cuerpo) })
const quitadoLimites = { tema: { id: 'q1', name: 'LÍMITES' }, unidad: { id: 'u1', name: 'Unidad 1' }, posUnidad: 0, posTema: 0 }

beforeEach(() => {
  viewer.actual = { id: 'sofia', isGuest: false }
  sentencias.length = 0
  db.alLeer = null
  db.fila = { user_id: 'sofia', status: 'active', units: unidades(), pedagogy_profile: { temasQuitados: [] }, programa_compartido_id: null, curso_id: null }
  sqlMock.mockReset()
  sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const q = partes.join('?').replace(/\s+/g, ' ')
    sentencias.push(q)
    const f = db.fila
    const propia = f && valores.includes(f.user_id) && f.status === 'active'
    if (q.startsWith(' SELECT units, pedagogy_profile,')) {
      const fila = propia ? [{ ...f }] : []
      db.alLeer?.()
      return fila
    }
    if (q.includes('UPDATE teacher_programs SET units')) {
      if (!propia || f!.programa_compartido_id || f!.curso_id) return []
      if (JSON.stringify(f!.units) !== JSON.stringify(JSON.parse(String(valores[valores.length - 1])))) return []
      f!.units = JSON.parse(String(valores[0]))
      return [{ id: 7 }]
    }
    return []
  })
})

const nombres = (u: { topics: { name: string }[] }[]) => u.flatMap((x) => x.topics.map((t) => t.name))
const escrituras = () => sentencias.filter((q) => /UPDATE|DELETE|INSERT/.test(q))

describe('PATCH /api/autodidacta/[id] { agregar } (CO1)', () => {
  it('suma al final de la unidad, cuenta los repetidos y escribe una sola vez sin tocar lo quitado', async () => {
    db.fila!.pedagogy_profile = { temasQuitados: [quitadoLimites] }
    const res = await PATCH(pedir({ agregar: [{ unidad: 'u1', temas: ['Series', 'limites', 'Sucesiones'] }] }), conId('7'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ sumados: 2, yaEstaban: 1, enOtraUnidad: [], unidades: 2 })
    expect(nombres(db.fila!.units as never)).toEqual(['Límites', 'Derivadas', 'Series', 'Sucesiones', 'Integrales'])
    expect(db.fila!.pedagogy_profile).toEqual({ temasQuitados: [quitadoLimites] })
    expect(escrituras()).toHaveLength(1)
    expect(escrituras()[0]).toMatch(/WHERE id = \? AND user_id = \?/)
    expect(escrituras()[0]).not.toContain('autodidacta_resultados')
    expect(escrituras()[0]).not.toContain('temasQuitados')
  })

  it('una unidad nueva se abre al final y los ids no chocan', async () => {
    const res = await PATCH(pedir({ agregar: [{ unidad: null, nombre: 'Unidad 3: Series', temas: ['Series'] }] }), conId('7'))
    expect(res.status).toBe(200)
    const u = db.fila!.units as { id: string; name: string; topics: { id: string }[] }[]
    expect(u.map((x) => x.name)).toEqual(['Unidad 1', 'Unidad 2', 'Unidad 3: Series'])
    const ids = u.flatMap((x) => [x.id, ...x.topics.map((t) => t.id)])
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('si todo ya estaba, 200 con 0 sumados y sin escribir', async () => {
    const res = await PATCH(pedir({ agregar: [{ unidad: 'u1', temas: ['LIMITES'] }] }), conId('7'))
    expect(await res.json()).toEqual({ sumados: 0, yaEstaban: 1, enOtraUnidad: [], unidades: 2 })
    expect(escrituras()).toHaveLength(0)
  })

  it('invitado: 401; ajena o archivada: 404; programa compartido o curso: 409', async () => {
    const cuerpo = { agregar: [{ unidad: 'u1', temas: ['x'] }] }
    viewer.actual = { id: 'g', isGuest: true }
    expect((await PATCH(pedir(cuerpo), conId('7'))).status).toBe(401)
    viewer.actual = { id: 'sofia', isGuest: false }
    db.fila!.user_id = 'otra'
    expect((await PATCH(pedir(cuerpo), conId('7'))).status).toBe(404)
    db.fila!.user_id = 'sofia'
    db.fila!.status = 'archived'
    expect((await PATCH(pedir(cuerpo), conId('7'))).status).toBe(404)
    db.fila!.status = 'active'
    db.fila!.programa_compartido_id = '12'
    expect((await PATCH(pedir(cuerpo), conId('7'))).status).toBe(409)
    db.fila!.programa_compartido_id = null
    db.fila!.curso_id = '3'
    expect((await PATCH(pedir(cuerpo), conId('7'))).status).toBe(409)
    expect(escrituras()).toHaveLength(0)
  })

  it('un cuerpo mal formado da 400 y no 500', async () => {
    const malos: unknown[] = [
      null, 'x', [], {}, [null], ['a'], [[]],
      [{ temas: ['x'] }],
      [{ unidad: 3, temas: ['x'] }],
      [{ unidad: '', temas: ['x'] }],
      [{ unidad: 'u1' }],
      [{ unidad: 'u1', temas: [] }],
      [{ unidad: 'u1', temas: 'x' }],
      [{ unidad: 'u1', temas: [1] }],
      [{ unidad: null, nombre: 4, temas: ['x'] }],
      [{ unidad: 'u1', temas: ['x'.repeat(301)] }],
      [{ unidad: null, nombre: 'x'.repeat(301), temas: ['x'] }],
      [{ unidad: 'u1', temas: Array.from({ length: 501 }, (_, i) => `t${i}`) }],
      Array.from({ length: 31 }, () => ({ unidad: null, temas: ['x'] })),
      [{ unidad: 'u1', temas: ['  '] }],
    ]
    for (const agregar of malos) {
      const res = await PATCH(pedir({ agregar }), conId('7'))
      expect(res.status, JSON.stringify(agregar)?.slice(0, 60)).toBe(400)
    }
    expect((await PATCH(new Request('http://localhost:3100/api/autodidacta/7', { method: 'PATCH', body: '{no' }), conId('7'))).status).toBeGreaterThanOrEqual(400)
    expect(escrituras()).toHaveLength(0)
  })

  it('los topes de la materia: 501 temas en total y una unidad que no existe dan 400 sin escribir', async () => {
    const res = await PATCH(pedir({ agregar: [{ unidad: 'u1', temas: Array.from({ length: 498 }, (_, i) => `t${i}`) }] }), conId('7'))
    expect(res.status).toBe(400)
    expect((await PATCH(pedir({ agregar: [{ unidad: 'nada', temas: ['x'] }] }), conId('7'))).status).toBe(400)
    expect(escrituras()).toHaveLength(0)
  })

  it('si los temas cambiaron entre la lectura y la escritura: 409 y no se pisa', async () => {
    db.alLeer = () => {
      db.fila!.units = [...(db.fila!.units as unknown[]), { id: 'u9', name: 'Otra', topics: [{ id: 'z', name: 'Z' }] }]
    }
    const res = await PATCH(pedir({ agregar: [{ unidad: 'u1', temas: ['nuevo'] }] }), conId('7'))
    expect(res.status).toBe(409)
    expect(nombres(db.fila!.units as never)).not.toContain('nuevo')
  })

  it('`temas` (CH1) no se confunde con `agregar`: sin temas válidos sigue dando su 400', async () => {
    expect((await PATCH(pedir({ temas: [] }), conId('7'))).status).toBe(400)
  })
})
