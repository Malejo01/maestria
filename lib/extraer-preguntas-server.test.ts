import { describe, expect, it, vi } from 'vitest'

const { extraerTexto } = vi.hoisted(() => ({ extraerTexto: vi.fn() }))
vi.mock('@/lib/lectura-programa-server', async (original) => ({ ...(await original<typeof import('@/lib/lectura-programa-server')>()), extraerTextoDePrograma: extraerTexto }))

import { leerExamen, textoDelExamen } from './extraer-preguntas-server'
import { MIME_DOCX } from '@/lib/lectura-programa-server'
import { MIME_PDF, mensajeDePdfGrande, PdfDemasiadoGrande } from '@/lib/lectura-programa'
import { EXAMEN_VIEJO } from '@/lib/textos'
import { pdfDePrueba } from '@/tests/pdf-sintetico'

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
  it('L26 · un Word vacío ya es ilegible al leerlo, antes del cupo', async () => {
    extraerTexto.mockResolvedValue({ texto: '\n ', paginas: 0 })
    expect(await textoDelExamen(Buffer.from('x'), MIME_DOCX)).toEqual({ ok: false, motivo: 'ilegible' })
    extraerTexto.mockResolvedValue({ texto: 'Pregunta 1', paginas: 0 })
    expect(await textoDelExamen(Buffer.from('x'), MIME_DOCX)).toMatchObject({ ok: true, texto: 'Pregunta 1' })
  })
  it('una salida que no cumple el esquema, o un corte de tiempo, no rompen', async () => {
    expect(await leerExamen({ buffer: Buffer.from('p'), mimeType: 'image/png', temas: [], llamar: async () => ({ objeto: { nada: 1 } }) })).toEqual({ ok: false, motivo: 'sin_respuesta' })
    const tiempo = Object.assign(new Error('t'), { name: 'TimeoutError' })
    expect(await leerExamen({ buffer: Buffer.from('p'), mimeType: 'image/png', temas: [], llamar: async () => { throw tiempo } })).toEqual({ ok: false, motivo: 'tiempo' })
  })
})

describe('L26-b · los topes al leer el PDF del examen', () => {
  const conElLectorDeVerdad = async () => {
    const real = await vi.importActual<typeof import('@/lib/lectura-programa-server')>('@/lib/lectura-programa-server')
    extraerTexto.mockImplementation(real.extraerTextoDePrograma)
  }
  const mensajeDe = (paginas: number) => mensajeDePdfGrande(new PdfDemasiadoGrande('paginas', paginas), EXAMEN_VIEJO.seguirConMenos)

  it('pasado de páginas no va al modelo y dice qué hacer', async () => {
    await conElLectorDeVerdad()
    const llamar = vi.fn()
    const r = await leerExamen({ buffer: pdfDePrueba({ paginas: 601 }), mimeType: MIME_PDF, temas: [], llamar })
    expect(r).toEqual({ ok: false, motivo: 'pdf_grande', mensaje: mensajeDe(601) })
    expect(llamar).not.toHaveBeenCalled()
  })
  it('un PDF chico se lee como siempre', async () => {
    await conElLectorDeVerdad()
    const llamar = vi.fn(async (_p: unknown) => ({ objeto: SALIDA as unknown }))
    expect((await leerExamen({ buffer: pdfDePrueba(), mimeType: MIME_PDF, temas: [], llamar })).ok).toBe(true)
    expect(llamar).toHaveBeenCalledTimes(1)
  })
  it('un PDF que el lector no puede abrir sigue yendo entero al modelo', async () => {
    extraerTexto.mockRejectedValue(new Error('parser roto'))
    const llamar = vi.fn(async (_p: unknown) => ({ objeto: SALIDA as unknown }))
    expect((await leerExamen({ buffer: Buffer.from('%PDF-1.5'), mimeType: MIME_PDF, temas: [], llamar })).ok).toBe(true)
    expect((llamar.mock.calls[0][0] as { archivo: { type: string } }).archivo.type).toBe('file')
  })
  it('lo ya leído no se vuelve a leer', async () => {
    extraerTexto.mockResolvedValue({ texto: 'Pregunta 1: el 2 es par. V o F', paginas: 1 })
    const leido = await textoDelExamen(Buffer.from('x'), MIME_DOCX)
    extraerTexto.mockClear()
    const llamar = vi.fn(async (_p: unknown) => ({ objeto: SALIDA as unknown }))
    expect((await leerExamen({ buffer: Buffer.from('x'), mimeType: MIME_DOCX, temas: [], leido, llamar })).ok).toBe(true)
    expect(extraerTexto).not.toHaveBeenCalled()
  })
})
