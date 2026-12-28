import { describe, expect, it, vi } from 'vitest'
vi.mock('ai', () => ({ generateObject: vi.fn() }))
const { captureFileParsingFailure } = vi.hoisted(() => ({ captureFileParsingFailure: vi.fn() }))
vi.mock('@/lib/observability', async (original) => ({ ...(await original<typeof import('@/lib/observability')>()), captureFileParsingFailure }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: vi.fn() }))
vi.mock('@/lib/modelos-ia', () => ({ modeloPara: () => ({ modelo: {}, id: 'x', proveedor: 'x' }) }))

import { leerArchivoDePrograma, type DependenciasDeLectura } from './programas-compartidos-lectura-server'
import { extraerTextoDePrograma } from './lectura-programa-server'
import { docxConBomba } from '@/tests/docx-bomba'
import { pdfDePrueba } from '@/tests/pdf-sintetico'
import { LECTURA_DE_PROGRAMA } from './textos'

const TEXTO = 'Unidad 1: Fundamentos. Concepto de número, operaciones y propiedades. '.repeat(8)
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(200)])

function deps(extra: Partial<DependenciasDeLectura> = {}) {
  const finish = vi.fn(async () => {})
  const fail = vi.fn(async () => {})
  const leerTexto = vi.fn(async () => ({
    ok: true as const,
    parsed: { units: [{ name: 'Unidad 1', topics: [{ name: 'Números' }, { name: 'Operaciones' }] }], materia: 'Matemática simulada' },
    usage: undefined as never,
  }))
  const leerArchivo = vi.fn()
  const d: DependenciasDeLectura = {
    extraerTexto: vi.fn(async () => ({ texto: TEXTO, paginas: 1 })) as never,
    guard: vi.fn(async () => ({ ok: true, finish, fail, alRespaldo: undefined })) as never,
    elegirModelo: () => ({}) as never,
    leerTexto: leerTexto as never,
    leerArchivo: leerArchivo as never,
    ...extra,
  }
  return { d, finish, fail, leerTexto, leerArchivo }
}

const archivo = (extra: Partial<{ nombre: string; tipo: string; buffer: Buffer }> = {}) => ({ nombre: 'programa-ficticio.pdf', tipo: 'application/pdf', buffer: PDF, ...extra })

describe('BR1 · lectura de un archivo (simulada, sin IA real)', () => {
  it('lee una sola vez, devuelve el temario y cierra el uso', async () => {
    const { d, finish, leerTexto } = deps()
    const r = await leerArchivoDePrograma(archivo(), d)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.metodo).toBe('ai')
      expect(r.respuesta.titulo).toBe('Matemática simulada')
      expect(r.respuesta.units[0].topics.length).toBeGreaterThan(0)
    }
    expect(leerTexto).toHaveBeenCalledTimes(1)
    expect(finish).toHaveBeenCalledTimes(1)
  })

  it('un tipo que no es de programa o una cabecera falsa no abre el guard', async () => {
    const { d } = deps()
    expect((await leerArchivoDePrograma(archivo({ nombre: 'a.exe', tipo: 'application/x-msdownload' }), d)).ok).toBe(false)
    const falso = await leerArchivoDePrograma(archivo({ buffer: Buffer.from('esto no es un pdf, es texto plano largo') }), d)
    expect(falso).toMatchObject({ ok: false, status: 400 })
    expect(d.guard).not.toHaveBeenCalled()
  })

  it('un archivo sin texto legible es 422 y no gasta IA', async () => {
    const { d } = deps({ extraerTexto: vi.fn(async () => ({ texto: 'poco', paginas: 1 })) as never })
    // Un PDF con muy poco texto se lee como escaneo: va entero al modelo.
    const { d: d2, leerArchivo } = deps({ extraerTexto: vi.fn(async () => ({ texto: 'poco', paginas: 1 })) as never })
    leerArchivo.mockResolvedValue({ ok: false, error: new Error('nada') })
    expect(await leerArchivoDePrograma(archivo(), d2)).toMatchObject({ ok: false, status: 422 })
    const docx = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(100)])
    expect(await leerArchivoDePrograma(archivo({ nombre: 'a.docx', tipo: '', buffer: docx }), d)).toMatchObject({ ok: false, status: 422 })
    expect(d.guard).not.toHaveBeenCalled()
  })

  it('si el modelo no cumple el esquema, cae al respaldo sin IA y marca el intento fallido', async () => {
    const { d, fail } = deps()
    ;(d.leerTexto as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: false, error: new Error('esquema') })
    const r = await leerArchivoDePrograma(archivo(), d)
    expect(r).toMatchObject({ ok: true, metodo: 'heuristic' })
    expect(fail).toHaveBeenCalledTimes(1)
  })

  it('si el guard corta (tope), devuelve su estado y mensaje', async () => {
    const { d } = deps({
      guard: vi.fn(async () => ({ ok: false, response: new Response(JSON.stringify({ error: 'Tope diario' }), { status: 429 }) })) as never,
    })
    expect(await leerArchivoDePrograma(archivo(), d)).toEqual({ ok: false, status: 429, error: 'Tope diario' })
  })

  it('LS286b · un .docx con bomba de compresión (lectura REAL del texto): 422 y no gasta IA', async () => {
    const { d } = deps({ extraerTexto: extraerTextoDePrograma })
    const r = await leerArchivoDePrograma(archivo({ nombre: 'bomba.docx', tipo: '', buffer: docxConBomba() }), d)
    expect(r).toMatchObject({ ok: false, status: 422 })
    expect(d.guard).not.toHaveBeenCalled()
  })
})

describe('hotfix 14/12 · si el parser del PDF falla, el modelo lee el archivo entero', () => {
  it('un PDF que pdf-parse no abre va entero al modelo (no 422)', async () => {
    const leerArchivo = vi.fn(async () => ({
      ok: true as const,
      parsed: { units: [{ name: 'Unidad 1', topics: [{ name: 'Tema A' }, { name: 'Tema B' }] }], materia: 'Didáctica ficticia' },
      usage: undefined as never,
    }))
    const { d, leerTexto, finish } = deps({ extraerTexto: vi.fn(async () => { throw new Error('DOMMatrix is not defined') }) as never, leerArchivo: leerArchivo as never })
    const r = await leerArchivoDePrograma(archivo(), d)
    expect(r.ok).toBe(true)
    expect(leerArchivo).toHaveBeenCalledTimes(1)
    expect(leerTexto).not.toHaveBeenCalled()
    expect(finish).toHaveBeenCalledTimes(1)
  })

  it('un Word que no se puede abrir sigue siendo 422 y no gasta IA', async () => {
    const { d } = deps({ extraerTexto: vi.fn(async () => { throw new Error('roto') }) as never })
    const docx = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(200)])
    const r = await leerArchivoDePrograma(archivo({ nombre: 'p.docx', tipo: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: docx }), d)
    expect(r).toMatchObject({ ok: false, status: 422 })
    expect(d.guard).not.toHaveBeenCalled()
  })
})

describe('L26-a (C438, C439) · los topes del PDF (lectura REAL del texto)', () => {
  it('601 páginas: 422 con el texto, sin guard (no abre uso) y sin llamar al modelo', async () => {
    const { d, leerTexto, leerArchivo } = deps({ extraerTexto: extraerTextoDePrograma })
    const r = await leerArchivoDePrograma(archivo({ buffer: pdfDePrueba({ paginas: 601 }) }), d)
    expect(r).toEqual({ ok: false, status: 422, error: LECTURA_DE_PROGRAMA.pdfConDemasiadasPaginas(601, 600, LECTURA_DE_PROGRAMA.seguirConMenos), pdfGrande: true })
    expect(d.guard).not.toHaveBeenCalled()
    expect(leerTexto).not.toHaveBeenCalled()
    expect(leerArchivo).not.toHaveBeenCalled()
  })

  it('un PDF chico se lee como hoy', async () => {
    const { d, leerTexto, finish } = deps({ extraerTexto: extraerTextoDePrograma })
    const contenido = `BT /F1 10 Tf 14 TL 40 760 Td ${'(Unidad 1: Fracciones y decimales) Tj T* '.repeat(20)}ET`
    const r = await leerArchivoDePrograma(archivo({ buffer: pdfDePrueba({ paginas: 2, contenido }) }), d)
    expect(r).toMatchObject({ ok: true, metodo: 'ai' })
    expect(leerTexto).toHaveBeenCalledTimes(1)
    expect(finish).toHaveBeenCalledTimes(1)
  })
})

describe('L26-a · el PDF grande queda registrado', () => {
  it('con el parser y el peso, sin el nombre del archivo', async () => {
    const { d } = deps({ extraerTexto: extraerTextoDePrograma })
    const buffer = pdfDePrueba({ paginas: 601 })
    await leerArchivoDePrograma(archivo({ buffer }), d)
    expect(captureFileParsingFailure).toHaveBeenCalledWith(expect.objectContaining({ name: 'PdfDemasiadoGrande' }), { parser: 'pdf-parse', mimeType: 'application/pdf', sizeBytes: buffer.length })
  })
})
