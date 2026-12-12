import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS302 · la IA sugiere la corrección de un ensayo. Sin docente 401; id inválido 400; una
 * respuesta ajena da la misma 404 que una inexistente y NO abre uso de IA; sin rúbrica 422;
 * el camino feliz guarda la sugerencia; si la IA falla se cierra la fila como fallida.
 */
const m = vi.hoisted(() => ({
  docente: { id: 'docente-1' } as { id: string } | null,
  ensayo: { rubrica: [{ criterio: 'c' }] } as { rubrica: unknown[] } | null,
  ensayoLanza: false as false | string,
  captureRouteFailure: vi.fn(),
  guardOk: true,
  fin: vi.fn(),
  fallo: vi.fn(),
  guard: vi.fn(),
  sugerir: vi.fn(),
  guardar: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn(), captureRouteFailure: m.captureRouteFailure }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: m.guard }))
vi.mock('@/lib/ensayo-ia', () => ({ sugerirCorreccion: m.sugerir }))
vi.mock('@/lib/correcciones-server', () => ({
  ensayoDelDocente: vi.fn(async () => {
    if (m.ensayoLanza) throw Object.assign(new Error('falta la tabla'), m.ensayoLanza === 'migracion' ? { code: '42P01' } : {})
    return m.ensayo
  }),
  guardarSugerencia: m.guardar,
}))

import { POST } from './route'

const sugerir = (answerId: string) =>
  POST(new Request('http://x.test/api', { method: 'POST' }), { params: Promise.resolve({ answerId }) })

beforeEach(() => {
  m.docente = { id: 'docente-1' }
  m.ensayo = { rubrica: [{ criterio: 'c' }] }
  m.ensayoLanza = false
  m.captureRouteFailure.mockReset()
  m.guardOk = true
  m.fin.mockReset().mockResolvedValue(undefined)
  m.fallo.mockReset().mockResolvedValue(undefined)
  m.guard.mockReset().mockImplementation(async () =>
    m.guardOk
      ? { ok: true, finish: m.fin, fail: m.fallo, alRespaldo: false }
      : { ok: false, response: new Response(JSON.stringify({ error: 'cupo' }), { status: 429 }) },
  )
  m.sugerir.mockReset().mockResolvedValue({ nota: 7 })
  m.guardar.mockReset().mockResolvedValue(undefined)
})

describe('POST /api/teacher/correcciones/[answerId]/sugerir', () => {
  it('sin docente: 401 y no abre uso de IA', async () => {
    m.docente = null
    expect((await sugerir('4')).status).toBe(401)
    expect(m.guard).not.toHaveBeenCalled()
  })

  it.each(['abc', '0', '-3', '1.5'])('id %s: 400 sin abrir uso', async (id) => {
    expect((await sugerir(id)).status).toBe(400)
    expect(m.guard).not.toHaveBeenCalled()
  })

  it('respuesta ajena o inexistente: 404 (la misma) sin abrir uso', async () => {
    m.ensayo = null
    const res = await sugerir('4')
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe('No encontramos esa respuesta.')
    expect(m.guard).not.toHaveBeenCalled()
    expect(m.guardar).not.toHaveBeenCalled()
  })

  it('sin la tabla de correcciones (42P01): 409 sin abrir uso y sin avisar (es la válvula)', async () => {
    m.ensayoLanza = 'migracion'
    expect((await sugerir('4')).status).toBe(409)
    expect(m.guard).not.toHaveBeenCalled()
    expect(m.captureRouteFailure).not.toHaveBeenCalled()
  })

  it('LS318: otro error de la base también da 409, pero se avisa', async () => {
    m.ensayoLanza = 'otro'
    expect((await sugerir('4')).status).toBe(409)
    expect(m.guard).not.toHaveBeenCalled()
    expect(m.captureRouteFailure).toHaveBeenCalledTimes(1)
  })

  it('pregunta sin rúbrica: 422 sin abrir uso', async () => {
    m.ensayo = { rubrica: [] }
    expect((await sugerir('4')).status).toBe(422)
    expect(m.guard).not.toHaveBeenCalled()
  })

  it('sin cupo de IA: devuelve la respuesta del guard y no llama al modelo', async () => {
    m.guardOk = false
    expect((await sugerir('4')).status).toBe(429)
    expect(m.sugerir).not.toHaveBeenCalled()
  })

  it('camino feliz: guarda la sugerencia del docente y cierra el uso', async () => {
    const res = await sugerir('4')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ sugerencia: { nota: 7 } })
    expect(m.guardar).toHaveBeenCalledWith('docente-1', 4, { nota: 7 })
    expect(m.fin).toHaveBeenCalledTimes(1)
    expect(m.fallo).not.toHaveBeenCalled()
  })

  it('la IA devuelve algo inválido: 502 y no guarda', async () => {
    m.sugerir.mockResolvedValue(null)
    expect((await sugerir('4')).status).toBe(502)
    expect(m.guardar).not.toHaveBeenCalled()
  })

  it('la IA falla: 500 y la fila de uso se marca fallida', async () => {
    m.sugerir.mockRejectedValue(new Error('modelo caído'))
    const res = await sugerir('4')
    expect(res.status).toBe(500)
    expect(m.fallo).toHaveBeenCalledTimes(1)
    expect(m.guardar).not.toHaveBeenCalled()
  })
})
