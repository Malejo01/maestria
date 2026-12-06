import { beforeEach, describe, expect, it, vi } from 'vitest'
import { generateObject } from 'ai'
import { guardAiCall } from '@/lib/ai-guard'
import { getTeacherViewer } from '@/lib/auth-session'
import { POST } from './route'

vi.mock('ai', () => ({ generateObject: vi.fn() }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn() }))
vi.mock('@/lib/modelos-ia', () => ({ modeloPara: () => ({ modelo: {}, id: 'claude-haiku-5-5', proveedor: 'anthropic' }) }))
vi.mock('@/lib/ayuda-server', () => ({
  leerGuias: async () => [{ slug: 'armar-una-tarea', titulo: 'Armar una tarea', resumen: 'Pasos', orden: 1, accion: null, accionTexto: null, partes: [] }],
}))

const generar = vi.mocked(generateObject)
const guardia = vi.mocked(guardAiCall)
const docente = vi.mocked(getTeacherViewer)

const finish = vi.fn()
const fail = vi.fn()
const pedido = (pregunta: unknown) => new Request('http://localhost/api/ayuda/como-hago', { method: 'POST', body: JSON.stringify({ pregunta }) })

beforeEach(() => {
  vi.clearAllMocks()
  docente.mockResolvedValue({ id: 'd1', email: 'd@x.com', role: 'DOCENTE', isGuest: false, displayName: 'D' } as never)
  guardia.mockResolvedValue({ ok: true, finish, fail, actor: 'docente' } as never)
})

describe('POST /api/ayuda/como-hago (AN5)', () => {
  it('un alumno o invitado: 403 y no se llama a nada', async () => {
    docente.mockResolvedValue(null)
    expect((await POST(pedido('hola'))).status).toBe(403)
    expect(guardia).not.toHaveBeenCalled()
    expect(generar).not.toHaveBeenCalled()
  })

  it('pregunta vacía o de más de 300 letras: 400 sin gastar', async () => {
    expect((await POST(pedido('   '))).status).toBe(400)
    expect((await POST(pedido('a'.repeat(301)))).status).toBe(400)
    expect(guardia).not.toHaveBeenCalled()
  })

  it('pasa por el guard con el bucket y el uso «ayuda»', async () => {
    generar.mockResolvedValue({ object: { respuesta: 'Tocá Armar.', accion: 'armar-tarea', articulo: null }, usage: { inputTokens: 900, outputTokens: 30 } } as never)
    const res = await POST(pedido('cómo armo una tarea'))
    expect(guardia).toHaveBeenCalledWith(expect.objectContaining({ bucket: 'ayuda', uso: 'ayuda', actor: 'docente' }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ respuesta: 'Tocá Armar.', accion: 'armar-tarea', articulo: null, sabe: true })
    expect(finish).toHaveBeenCalledWith(expect.objectContaining({ inputTokens: 900, outputTokens: 30 }))
  })

  it('una acción inventada vuelve como «no sé» y sin ruta', async () => {
    generar.mockResolvedValue({ object: { respuesta: 'Andá a /admin', accion: 'ir-al-admin', articulo: null }, usage: {} } as never)
    const cuerpo = await (await POST(pedido('cómo entro al admin'))).json()
    expect(cuerpo).toMatchObject({ accion: null, articulo: null, sabe: false })
    expect(JSON.stringify(cuerpo)).not.toContain('/admin')
  })

  it('un artículo del índice vuelve con su título', async () => {
    generar.mockResolvedValue({ object: { respuesta: 'Leé la guía.', accion: null, articulo: 'armar-una-tarea' }, usage: {} } as never)
    expect((await (await POST(pedido('guía de tareas'))).json()).articulo).toEqual({ slug: 'armar-una-tarea', titulo: 'Armar una tarea' })
  })

  it('el tope diario: 429 con texto amable y Retry-After', async () => {
    guardia.mockResolvedValue({ ok: false, response: Response.json({ error: 'genérico' }, { status: 429, headers: { 'Retry-After': '120' } }) } as never)
    const res = await POST(pedido('algo'))
    expect(res.status).toBe(429)
    expect(res.headers.get('Retry-After')).toBe('120')
    expect((await res.json()).error).toMatch(/Volvé mañana/)
    expect(generar).not.toHaveBeenCalled()
  })

  it('otro corte del guard (presupuesto) pasa tal cual', async () => {
    guardia.mockResolvedValue({ ok: false, response: Response.json({ error: 'pausada' }, { status: 503 }) } as never)
    expect((await POST(pedido('algo'))).status).toBe(503)
  })

  it('si la IA falla: 502, la fila queda como fallida', async () => {
    generar.mockRejectedValue(new Error('caída'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await POST(pedido('algo'))
    expect(res.status).toBe(502)
    expect(fail).toHaveBeenCalled()
    expect(finish).not.toHaveBeenCalled()
  })
})
