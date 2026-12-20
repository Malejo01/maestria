import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * CH1 · PATCH /api/autodidacta/[id] { temas }: editar los temas (quitar y volver a poner). Contra `cambiarTemasDeMateria`
 * de verdad, con la base simulada: una sola fila que se lee y se escribe, y el registro de cada sentencia.
 */
const { viewer, sqlMock, db, sentencias } = vi.hoisted(() => ({
  viewer: { actual: { id: 'sofia', isGuest: false } as { id: string; isGuest: boolean } | null },
  sqlMock: vi.fn(),
  db: { fila: null as null | { user_id: string; status: string; units: unknown; pedagogy_profile: Record<string, unknown>; programa_compartido_id: string | null; curso_id: string | null } },
  sentencias: [] as string[],
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => viewer.actual }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ tieneLa076: async () => false }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDeLaMateria: async () => null }))
vi.mock('@/lib/portal-materia-server', () => ({ viewerParaMateriaDe: async (v: unknown) => (v ? { viewer: v, portal: null } : null) }))

import { GET, PATCH } from './route'

const unidades = () => [
  { id: 'u1', name: 'Unidad 1', topics: [{ id: 'a', name: 'El concepto de cultura' }, { id: 'basura', name: 'Instituto Ficticio de Prueba' }] },
  { id: 'u2', name: 'Unidad 2', topics: [{ id: 'c', name: 'Familia y parentesco' }] },
]
const conId = (id: string) => ({ params: Promise.resolve({ id }) })
const pedir = (cuerpo: unknown) => new Request('http://localhost:3000/api/autodidacta/7', { method: 'PATCH', body: JSON.stringify(cuerpo) })

beforeEach(() => {
  viewer.actual = { id: 'sofia', isGuest: false }
  sentencias.length = 0
  db.fila = { user_id: 'sofia', status: 'active', units: unidades(), pedagogy_profile: { area: 'sociales' }, programa_compartido_id: null, curso_id: null }
  sqlMock.mockReset()
  sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const q = partes.join('?').replace(/\s+/g, ' ')
    sentencias.push(q)
    const f = db.fila
    const propia = f && valores.includes(f.user_id) && f.status === 'active'
    if (q.startsWith(' SELECT units, pedagogy_profile,') || q.includes('SELECT id, subject_name, fecha_examen, units')) {
      return propia ? [{ id: 7, subject_name: 'Antropología', fecha_examen: null, nivel: 'Superior', pase_hasta: null, ...f }] : []
    }
    if (q.includes('UPDATE teacher_programs SET units')) {
      if (!propia || f!.programa_compartido_id || f!.curso_id) return []
      if (JSON.stringify(f!.units) !== JSON.stringify(JSON.parse(String(valores[4])))) return []
      f!.units = JSON.parse(String(valores[0]))
      // La escritura fusiona en SQL (`|| jsonb_build_object('temasQuitados', …)`): el mock hace lo mismo.
      f!.pedagogy_profile = { ...f!.pedagogy_profile, temasQuitados: JSON.parse(String(valores[1])) }
      return [{ id: 7 }]
    }
    return []
  })
})

const nombres = (u: { topics: { name: string }[] }[]) => u.flatMap((x) => x.topics.map((t) => t.name))

describe('PATCH /api/autodidacta/[id] { temas } (CH1)', () => {
  it('propia y activa: 200, la lectura siguiente trae lo nuevo, lo quitado queda guardado con su unidad y posición', async () => {
    const res = await PATCH(pedir({ temas: ['a', 'c'] }), conId('7'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ unidades: 2, temas: 2, quitados: 1 })
    expect(nombres(db.fila!.units as never)).toEqual(['El concepto de cultura', 'Familia y parentesco'])
    expect(sentencias.find((q) => q.includes('UPDATE'))).toContain("|| jsonb_build_object('temasQuitados'")
    expect(db.fila!.pedagogy_profile).toMatchObject({ area: 'sociales', temasQuitados: [{ tema: { id: 'basura', name: 'Instituto Ficticio de Prueba' }, unidad: { id: 'u1' }, posUnidad: 0, posTema: 1 }] })
    const lectura = await GET(new Request('http://localhost:3000/api/autodidacta/7'), conId('7'))
    const materia = await lectura.json()
    expect(nombres(materia.unidades)).toEqual(['El concepto de cultura', 'Familia y parentesco'])
    expect(materia.estados.map((e: { tema: string }) => e.tema)).not.toContain('Instituto Ficticio de Prueba')
    expect(materia.temasEditables).toBe(true)
    expect(materia.temasQuitados).toHaveLength(1)
  })

  it('volver a poner un tema lo devuelve a su lugar', async () => {
    await PATCH(pedir({ temas: ['a', 'c'] }), conId('7'))
    const res = await PATCH(pedir({ temas: ['a', 'basura', 'c'] }), conId('7'))
    expect(res.status).toBe(200)
    expect((db.fila!.units as { id: string; topics: { id: string }[] }[]).map((u) => `${u.id}:${u.topics.map((t) => t.id)}`)).toEqual(['u1:a,basura', 'u2:c'])
    expect((db.fila!.pedagogy_profile as { temasQuitados: unknown[] }).temasQuitados).toEqual([])
  })

  it('los nombres salen del servidor: un id inventado no escribe nada y 0 temas válidos da 400', async () => {
    const res = await PATCH(pedir({ temas: ['inventado'] }), conId('7'))
    expect(res.status).toBe(400)
    expect(db.fila!.units).toEqual(unidades())
    const otra = await PATCH(pedir({ temas: ['a', 'Tema Inventado que no existe'] }), conId('7'))
    expect(otra.status).toBe(200)
    expect(JSON.stringify(db.fila)).not.toContain('Tema Inventado')
  })

  it('0 temas o un cuerpo ilegible: 400', async () => {
    for (const temas of [[], 'a', [1], [''], null]) {
      expect((await PATCH(pedir({ temas }), conId('7'))).status).toBe(400)
    }
    expect(sentencias.some((q) => q.includes('UPDATE'))).toBe(false)
  })

  it('invitado: 401', async () => {
    viewer.actual = { id: 'g', isGuest: true }
    expect((await PATCH(pedir({ temas: ['a'] }), conId('7'))).status).toBe(401)
    viewer.actual = null
    expect((await PATCH(pedir({ temas: ['a'] }), conId('7'))).status).toBe(401)
  })

  it('ajena o archivada: 404', async () => {
    db.fila!.user_id = 'otra'
    expect((await PATCH(pedir({ temas: ['a'] }), conId('7'))).status).toBe(404)
    db.fila!.user_id = 'sofia'
    db.fila!.status = 'archived'
    expect((await PATCH(pedir({ temas: ['a'] }), conId('7'))).status).toBe(404)
  })

  it('con programa compartido o curso: 409 y no se escribe; la lectura no la ofrece', async () => {
    db.fila!.programa_compartido_id = '12'
    expect((await PATCH(pedir({ temas: ['a'] }), conId('7'))).status).toBe(409)
    db.fila!.programa_compartido_id = null
    db.fila!.curso_id = '3'
    expect((await PATCH(pedir({ temas: ['a'] }), conId('7'))).status).toBe(409)
    expect(sentencias.some((q) => q.includes('UPDATE'))).toBe(false)
    const materia = await (await GET(new Request('http://localhost:3000/api/autodidacta/7'), conId('7'))).json()
    expect(materia.temasEditables).toBe(false)
    expect(materia.temasQuitados).toBeUndefined()
  })

  it('una sola sentencia de escritura, con user_id e id, y ningún DELETE ni toque a los resultados', async () => {
    await PATCH(pedir({ temas: ['a', 'c'] }), conId('7'))
    const escrituras = sentencias.filter((q) => /UPDATE|DELETE|INSERT/.test(q))
    expect(escrituras).toHaveLength(1)
    expect(escrituras[0]).toMatch(/WHERE id = \? AND user_id = \?/)
    expect(escrituras[0]).not.toContain('autodidacta_resultados')
    expect(sentencias.some((q) => /DELETE/.test(q))).toBe(false)
  })
})

describe('CH1 · lo quitado no entra en ningún prompt', () => {
  it('«temasQuitados» solo aparece en los archivos de CH1', () => {
    const raiz = join(__dirname, '..', '..', '..', '..')
    const permitidos = new Set(
      [
        'lib/temas-de-la-materia.ts',
        'lib/temas-de-la-materia.test.ts',
        'lib/autodidacta-server.ts',
        'app/api/autodidacta/[id]/route.temas.test.ts',
        'app/api/autodidacta/[id]/route.agregar.test.ts',
        'components/autodidacta/editar-temas.tsx',
        'components/autodidacta/editar-temas.test.tsx',
        'app/(app)/autodidacta/[id]/page.tsx',
        'e2e/ch1-editar-temas.spec.ts',
      ].map((p) => p.split('/').join(sep)),
    )
    const hallazgos: string[] = []
    const recorrer = (dir: string) => {
      for (const nombre of readdirSync(dir)) {
        if (['node_modules', '.next', '.git', '.claude', 'docs', 'design-reference'].includes(nombre)) continue
        const ruta = join(dir, nombre)
        if (statSync(ruta).isDirectory()) recorrer(ruta)
        else if (/\.(ts|tsx)$/.test(nombre) && readFileSync(ruta, 'utf8').includes('temasQuitados')) {
          const rel = relative(raiz, ruta)
          if (!permitidos.has(rel)) hallazgos.push(rel)
        }
      }
    }
    for (const d of ['lib', 'app', 'components']) recorrer(join(raiz, d))
    expect(hallazgos).toEqual([])
  })
})
