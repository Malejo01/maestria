import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  docente: { id: 'docente-1' } as { id: string } | null,
  corta: null as Record<string, unknown> | null,
  revisadas: [] as unknown[][],
  lista: [{ respuestaId: 5 }] as unknown[],
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => m.docente }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/cortas-revisadas-server', () => ({
  cortasParaRevisar: async () => m.lista,
  cortaDeLaDocente: async () => m.corta,
  revisarCorta: async (...args: unknown[]) => {
    m.revisadas.push(args)
    return { correcta: true, nota: 7.5, aprobado: true }
  },
}))

import { GET, POST } from './route'

const post = (cuerpo: unknown) => POST(new Request('http://x/api/teacher/correcciones/cortas', { method: 'POST', body: JSON.stringify(cuerpo), headers: { 'Content-Type': 'application/json' } }))

beforeEach(() => {
  m.docente = { id: 'docente-1' }
  m.corta = { respuestaId: 5, intentoId: 7 }
  m.revisadas = []
})

describe('BO3 · GET /api/teacher/correcciones/cortas', () => {
  it('sin sesión de docente: 401', async () => {
    m.docente = null
    expect((await GET()).status).toBe(401)
  })
  it('devuelve la lista de la docente', async () => {
    const res = await GET()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ cortas: [{ respuestaId: 5 }] })
  })
})

describe('BO3 · POST /api/teacher/correcciones/cortas', () => {
  it('sin sesión de docente: 401 y no escribe', async () => {
    m.docente = null
    expect((await post({ respuestaId: 5, valoracion: 'bien' })).status).toBe(401)
    expect(m.revisadas).toEqual([])
  })

  it('una respuesta que no es suya: 404 y no escribe', async () => {
    m.corta = null
    expect((await post({ respuestaId: 5, valoracion: 'bien' })).status).toBe(404)
    expect(m.revisadas).toEqual([])
  })

  it.each([[{ valoracion: 'bien' }], [{ respuestaId: 'x', valoracion: 'bien' }], [{ respuestaId: -2, valoracion: 'bien' }], [{ respuestaId: 5, valoracion: 'Bien' }], [{ respuestaId: 5 }], [null]])('cuerpo inválido %j: 400', async (cuerpo) => {
    expect((await post(cuerpo)).status).toBe(400)
    expect(m.revisadas).toEqual([])
  })

  it('Bien, Mal y Parcial se aceptan; la nota se limpia y viaja', async () => {
    for (const v of ['bien', 'mal', 'parcial']) {
      const res = await post({ respuestaId: 5, valoracion: v, nota: '  Casi.  ' })
      expect(res.status).toBe(200)
      expect(await res.json()).toMatchObject({ ok: true, valoracion: v, nota: 7.5 })
    }
    expect(m.revisadas.map((a) => [a[2], a[3]])).toEqual([['bien', 'Casi.'], ['mal', 'Casi.'], ['parcial', 'Casi.']])
  })

  it('una nota vacía viaja como null', async () => {
    await post({ respuestaId: 5, valoracion: 'mal', nota: '   ' })
    expect(m.revisadas[0][3]).toBeNull()
  })
})
