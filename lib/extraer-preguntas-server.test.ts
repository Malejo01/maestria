import { describe, expect, it, vi } from 'vitest'

const { extraerTexto } = vi.hoisted(() => ({ extraerTexto: vi.fn() }))
vi.mock('@/lib/lectura-programa-server', async (original) => ({ ...(await original<typeof import('@/lib/lectura-programa-server')>()), extraerTextoDePrograma: extraerTexto }))

import { leerExamen } from './extraer-preguntas-server'
import { MIME_DOCX } from '@/lib/lectura-programa-server'
import { PdfDemasiadoGrande } from '@/lib/lectura-programa'

const SALIDA = { preguntas: [{ tipo: 'true_false', enunciado: 'a', opciones: null, indiceCorrecta: null, verdadero: true, numero: null, tolerancia: null, respuestaModelo: null, rubrica: null, explicacion: null, tema: null }] }

describe('BB1 · leer el examen con la lectura de archivos del temario', () => {
  it('un Word va como texto, con los temas en el prompt', async () => {
    extraerTexto.mockResolvedValue({ texto: 'Pregunta 1: el 2 es par. V o F', paginas: 0 })
    const llamar = vi.fn(async (_p: unknown) => ({ objeto: SALIDA as unknown, usage: { inputTokens: 10, outputTokens: 5 } }))
    const r = await leerExamen({ buffer: Buffer.from('x'), mimeType: MIME_DOCX, temas: ['Pares'], llamar })
    expect(r).toMatchObject({ ok: true, usage: { inputTokens: 10 } })
    const pedido = llamar.mock.calls[0][0] as { texto: string | null; archivo: unknown; prompt: string }
    expect(pedido.archivo).toBeNull()
    expect(pedido.prompt).toContain('- Pares')
    expect(pedido.prompt).toContain('el 2 es par')
  })
  it('una foto va entera al modelo', async () => {
    const llamar = vi.fn(async (_p: unknown) => ({ objeto: SALIDA as unknown }))
    const r = await leerExamen({ buffer: Buffer.from('png'), mimeType: 'image/png', temas: [], llamar })
    expect(r.ok).toBe(true)
    expect((llamar.mock.calls[0][0] as { archivo: { type: string } }).archivo.type).toBe('image')
  })
  it('un Word sin texto es ilegible y no llama a la IA', async () => {
    extraerTexto.mockResolvedValue({ texto: '  ', paginas: 0 })
    const llamar = vi.fn()
    expect(await leerExamen({ buffer: Buffer.from('x'), mimeType: MIME_DOCX, temas: [], llamar })).toEqual({ ok: false, motivo: 'ilegible' })
    expect(llamar).not.toHaveBeenCalled()
  })
  it('una salida que no cumple el esquema, o un corte de tiempo, no rompen', async () => {
    expect(await leerExamen({ buffer: Buffer.from('p'), mimeType: 'image/png', temas: [], llamar: async () => ({ objeto: { nada: 1 } }) })).toEqual({ ok: false, motivo: 'sin_respuesta' })
    const tiempo = Object.assign(new Error('t'), { name: 'TimeoutError' })
    expect(await leerExamen({ buffer: Buffer.from('p'), mimeType: 'image/png', temas: [], llamar: async () => { throw tiempo } })).toEqual({ ok: false, motivo: 'tiempo' })
  })
})

describe('EQC14.5 · un PDF que pasa los topes', () => {
  it('no va entero al modelo: se le dice qué hacer', async () => {
    extraerTexto.mockRejectedValue(new PdfDemasiadoGrande('paginas', 700))
    const llamar = vi.fn()
    const r = await leerExamen({ buffer: Buffer.from('p'), mimeType: 'application/pdf', temas: [], llamar })
    expect(r).toMatchObject({ ok: false, motivo: 'grande', mensaje: expect.stringContaining('700 páginas') })
    expect(llamar).not.toHaveBeenCalled()
  })
})
