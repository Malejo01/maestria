// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MENSAJE_CON_UN_PLAN } from '@/lib/planes'
import { ERRORES } from '@/lib/textos'
import { exportarParaMoodleAlPedirlo } from './exportar-moodle-perezoso'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const responder = (status: number, cuerpo: unknown) => {
  const pedido = vi.fn(async () => new Response(JSON.stringify(cuerpo), { status }))
  vi.stubGlobal('fetch', pedido)
  return pedido
}

describe('exportarParaMoodleAlPedirlo (L59 K13)', () => {
  it('pide el archivo al servidor, lo baja y devuelve su nombre', async () => {
    const pedido = responder(200, { nombre: 'tarea.txt', contenido: '::a', tipo: 'text/plain' })
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await expect(exportarParaMoodleAlPedirlo({ id: 7 } as never, 'gift')).resolves.toBe('tarea.txt')
    expect(pedido).toHaveBeenCalledWith('/api/teacher/quizzes/7/moodle?formato=gift')
    expect(click).toHaveBeenCalledTimes(1)
  })

  it('si el plan no lo incluye o el servidor falla, el error le llega a quien lo pidió', async () => {
    responder(402, { error: 'x' })
    await expect(exportarParaMoodleAlPedirlo({ id: 7 } as never, 'xml')).rejects.toThrow(MENSAJE_CON_UN_PLAN)
    responder(422, { error: 'Moodle no lo importaría: x' })
    await expect(exportarParaMoodleAlPedirlo({ id: 7 } as never, 'xml')).rejects.toThrow('Moodle no lo importaría')
  })

  it('sin red, el error es el texto de siempre y no el del navegador', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))
    await expect(exportarParaMoodleAlPedirlo({ id: 7 } as never, 'xml')).rejects.toThrow(ERRORES.generico)
  })
})
