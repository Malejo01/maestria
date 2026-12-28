import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  docente: { id: 'docente-1' } as { id: string } | null,
  corta: null as Record<string, unknown> | null,
  revisadas: [] as unknown[][],
  leidas: [] as unknown[][],
  lista: [{ respuestaId: 5 }] as unknown[],
  quitado: false,
  modalidad: null as string | null,
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => m.docente }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/modalidad-server', () => ({ leerModalidad: async () => m.modalidad }))
vi.mock('@/lib/cortas-revisadas-server', () => ({
  cortasParaRevisar: async () => m.lista,
  esDeAlguienQueYaNoEsta: async () => m.quitado,
  cortaDeLaDocente: async (...args: unknown[]) => {
    m.leidas.push(args)
    return m.corta
  },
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
  m.quitado = false
  m.modalidad = null
  m.revisadas = []
  m.leidas = []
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

describe('LS266 · BO3 · la docente sale de la sesión y lo ajeno no existe', () => {
  it('un alumno o un invitado (getTeacherViewer da null) no lee ni escribe: 401 en GET y POST', async () => {
    m.docente = null
    expect((await GET()).status).toBe(401)
    expect((await post({ respuestaId: 5, valoracion: 'mal' })).status).toBe(401)
    expect(m.leidas).toEqual([])
    expect(m.revisadas).toEqual([])
  })
  it('lee y revisa con el id de la sesión: un docenteId o teacherId en el cuerpo se ignora', async () => {
    await post({ respuestaId: 5, valoracion: 'bien', docenteId: 'otra-docente', teacherId: 'otra-docente', intentoId: 99 })
    expect(m.leidas[0]).toEqual(['docente-1', 5])
    expect(m.revisadas[0][0]).toBe('docente-1')
    expect(m.revisadas[0][1]).toEqual({ respuestaId: 5, intentoId: 7 })
  })
  it('una respuesta ajena y una que no existe dan la misma respuesta (404, mismo cuerpo) y no escriben', async () => {
    m.corta = null
    const a = await post({ respuestaId: 5, valoracion: 'bien' })
    const b = await post({ respuestaId: 987654, valoracion: 'bien' })
    expect([a.status, b.status]).toEqual([404, 404])
    expect(await a.json()).toEqual(await b.json())
    expect(m.revisadas).toEqual([])
  })
  it('una valoración inválida o un id raro se rechaza antes de buscar la respuesta', async () => {
    for (const cuerpo of [{ respuestaId: 5, valoracion: 'excelente' }, { respuestaId: 5, valoracion: ['bien'] }, { respuestaId: 5.5, valoracion: 'bien' }, { respuestaId: 0, valoracion: 'bien' }, { respuestaId: null, valoracion: 'bien' }, { respuestaId: '', valoracion: 'bien' }]) {
      expect((await post(cuerpo)).status).toBe(400)
    }
    expect(m.leidas).toEqual([])
  })
  it('la nota se limpia y tiene tope: una enorme da 400 (LS413: ya no se corta en silencio); con controles o sin ser texto, no llega tal cual', async () => {
    expect((await post({ respuestaId: 5, valoracion: 'mal', nota: 'a'.repeat(5000) })).status).toBe(400)
    expect(m.revisadas).toHaveLength(0)
    await post({ respuestaId: 5, valoracion: 'mal', nota: 'hola\u0000chau' })
    expect(m.revisadas[0][3]).toBe('holachau')
    await post({ respuestaId: 5, valoracion: 'mal', nota: 42 })
    expect(m.revisadas[1][3]).toBeNull()
  })
})

describe('BO3 · POST /api/teacher/correcciones/cortas · LS413', () => {
  it('una nota de más de 300 caracteres: 400 con el tope, no revisa (antes se cortaba sin avisar)', async () => {
    const res = await post({ respuestaId: 5, valoracion: 'bien', nota: 'a'.repeat(301) })
    expect(res.status).toBe(400)
    expect((await res.json()).error).toContain('300')
    expect(m.revisadas).toHaveLength(0)
  })
  it('de 300 justos pasa', async () => {
    expect((await post({ respuestaId: 5, valoracion: 'bien', nota: 'a'.repeat(300) })).status).toBe(200)
  })
})

describe('EQB40.2 · la corta de quien ya no está en el grupo', () => {
  it('404 con código propio y el texto según la modalidad; no escribe', async () => {
    m.corta = null
    m.quitado = true
    for (const [modalidad, texto] of [['curso', 'Este alumno ya no está en el curso.'], ['particular', 'Este alumno ya no está.'], [null, 'Este alumno ya no está en el grupo.']] as const) {
      m.modalidad = modalidad
      const res = await post({ respuestaId: 5, valoracion: 'bien' })
      expect(res.status).toBe(404)
      expect(await res.json()).toEqual({ error: texto, codigo: 'alumno_quitado' })
    }
    expect(m.revisadas).toEqual([])
  })

  it('cualquier otro 404 queda como estaba, sin código', async () => {
    m.corta = null
    expect(await (await post({ respuestaId: 5, valoracion: 'bien' })).json()).not.toHaveProperty('codigo')
  })
})

describe('EQE2.1 · cuánto suma «Parcial»', () => {
  it('un cuarto, la mitad o tres cuartos; otra cosa es 400; con Bien o Mal no viaja', async () => {
    for (const puntaje of [0.25, 0.5, 0.75]) expect((await post({ respuestaId: 5, valoracion: 'parcial', puntaje })).status).toBe(200)
    expect((await post({ respuestaId: 5, valoracion: 'parcial' })).status).toBe(200)
    expect((await post({ respuestaId: 5, valoracion: 'bien', puntaje: 0.25 })).status).toBe(200)
    expect(m.revisadas.map((a) => a[5])).toEqual([0.25, 0.5, 0.75, undefined, undefined])
    for (const puntaje of [2, 0, 0.3, '0.5', null]) expect((await post({ respuestaId: 5, valoracion: 'parcial', puntaje })).status).toBe(400)
    expect(m.revisadas).toHaveLength(5)
  })
})
