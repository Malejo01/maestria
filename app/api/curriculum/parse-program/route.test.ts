import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { generateObject } from 'ai'
import { guardAiCall } from '@/lib/ai-guard'
import { LECTURA_DE_PROGRAMA } from '@/lib/textos'
import { POST } from './route'
import { docxConBomba } from '@/tests/docx-bomba'
import { pdfDePrueba } from '@/tests/pdf-sintetico'

// LS235 · Las dos librerías de lectura se cargan una vez, acá (importación estática), antes de los tests: `pdf-parse` (con pdfjs) tarda
// unos 3 a 5 s y `mammoth` unos 7 s en cargarse, y las pagaba el primer test que las usaba (52 s el de «roto.pdf»
// con la máquina cargada, contra el tope de 15 s). Los tests miden la ruta, no la carga de la librería.
import 'pdf-parse'
import 'mammoth'

vi.mock('ai', () => ({ generateObject: vi.fn() }))
vi.mock('@/auth', () => ({ auth: vi.fn(async () => ({ user: { id: 'u1' } })) }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: vi.fn() }))
vi.mock('@/lib/modelos-ia', () => ({ modeloPara: () => ({ modelo: {}, id: 'x', proveedor: 'x' }) }))

const generar = vi.mocked(generateObject)
const guardia = vi.mocked(guardAiCall)
const finish = vi.fn()
const fail = vi.fn()

const FIXTURES = join(process.cwd(), 'qa-fixtures', 'programas-terciario')
const MIME_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

function pedido(bytes: Buffer, nombre: string, tipo: string) {
  const fd = new FormData()
  fd.append('file', new File([new Uint8Array(bytes)], nombre, { type: tipo }))
  return new Request('http://localhost/api/curriculum/parse-program', { method: 'POST', body: fd })
}

beforeEach(() => {
  vi.clearAllMocks()
  guardia.mockResolvedValue({ ok: true, finish, fail, actor: 'alumno' } as never)
})

describe('POST /api/curriculum/parse-program (BI7a)', () => {
  it('un archivo sin texto útil: 422 sin abrir el guard ni llamar a la IA', async () => {
    const res = await POST(pedido(Buffer.from('%PDF-1.4 roto'), 'roto.pdf', 'application/pdf'))
    expect(res.status).toBe(422)
    expect(guardia).not.toHaveBeenCalled()
    expect(generar).not.toHaveBeenCalled()
    expect(fail).not.toHaveBeenCalled()
  })

  it('LS286b · un .docx con tamaño descomprimido de gigas (zip bomb): 422 «no se pudo leer», sin abrir el guard ni la IA', async () => {
    const res = await POST(pedido(docxConBomba(), 'bomba.docx', MIME_DOCX))
    expect(res.status).toBe(422)
    expect((await res.json()).error).toBe(LECTURA_DE_PROGRAMA.noSePudoLeer)
    expect(guardia).not.toHaveBeenCalled()
    expect(generar).not.toHaveBeenCalled()
  })

  it.each([
    ['didactica-de-la-matematica.pdf', 'application/pdf'],
    ['didactica-de-la-matematica.docx', MIME_DOCX],
  ])('el %s del fixture se lee y llega a la IA con sus unidades', async (nombre, tipo) => {
    generar.mockResolvedValue({
      object: { units: [{ name: 'Unidad 1', topics: [{ name: 'Valor posicional' }] }] },
      usage: { inputTokens: 10, outputTokens: 5 },
    } as never)
    const res = await POST(pedido(readFileSync(join(FIXTURES, nombre)), nombre, tipo))
    expect(res.status).toBe(200)
    expect(guardia).toHaveBeenCalledTimes(1)
    const prompt = (generar.mock.calls[0][0] as { prompt: string }).prompt
    expect(prompt).toContain('Unidad 1')
    expect(prompt).toContain('sistema de numeración decimal')
    expect(finish).toHaveBeenCalled()
  })

  it('BI7f · devuelve el nombre de la materia que leyó la IA; sin nombre, no manda titulo', async () => {
    const docx = readFileSync(join(FIXTURES, 'didactica-de-la-matematica.docx'))
    generar.mockResolvedValueOnce({
      object: { materia: '  Didáctica de la Matemática ', units: [{ name: 'Unidad 1', topics: [{ name: 'Valor posicional' }] }] },
      usage: { inputTokens: 10, outputTokens: 5 },
    } as never)
    const conNombre = await (await POST(pedido(docx, 'didactica.docx', MIME_DOCX))).json()
    expect(conNombre.titulo).toBe('Didáctica de la Matemática')
    generar.mockResolvedValueOnce({
      object: { materia: null, units: [{ name: 'Unidad 1', topics: [{ name: 'Valor posicional' }] }] },
      usage: { inputTokens: 10, outputTokens: 5 },
    } as never)
    const sinNombre = await (await POST(pedido(docx, 'didactica.docx', MIME_DOCX))).json()
    expect(sinNombre.titulo).toBeUndefined()
    generar.mockResolvedValueOnce({
      object: { materia: 'M'.repeat(300), units: [{ name: 'Unidad 1', topics: [{ name: 'Valor posicional' }] }] },
      usage: { inputTokens: 10, outputTokens: 5 },
    } as never)
    const largo = await (await POST(pedido(docx, 'didactica.docx', MIME_DOCX))).json()
    expect(largo.extractionMethod).toBe('ai')
    expect(largo.titulo).toHaveLength(120)
  })
})

describe('POST /api/curriculum/parse-program (BK1 · escaneos y fotos)', () => {
  const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0, 0, 0, 0, 0, 0])
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
  const WEBP = Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1')
  const FOTO = JPG

  it.each([
    ['programa.jpg', 'image/jpeg'],
    ['programa.png', 'image/png'],
    ['programa.webp', 'image/webp'],
  ])('una foto (%s) va entera al modelo, con el mismo guard, y se lee', async (nombre, tipo) => {
    const FOTO = nombre.endsWith('png') ? PNG : nombre.endsWith('webp') ? WEBP : JPG
    generar.mockResolvedValue({
      object: { materia: 'Álgebra', units: [{ name: 'Unidad 1', topics: [{ name: 'Lógica proposicional' }] }] },
      usage: { inputTokens: 10, outputTokens: 5 },
    } as never)
    const res = await POST(pedido(FOTO, nombre, tipo))
    expect(res.status).toBe(200)
    expect((await res.json()).titulo).toBe('Álgebra')
    expect(guardia).toHaveBeenCalledTimes(1)
    expect(guardia).toHaveBeenCalledWith({ bucket: 'program_upload', uso: 'leer_programa' })
    const llamada = generar.mock.calls[0][0] as { prompt?: string; messages?: { content: { type: string }[] }[] }
    expect(llamada.prompt).toBeUndefined()
    expect(llamada.messages?.[0].content.map((c) => c.type)).toEqual(['text', 'image'])
    expect(finish).toHaveBeenCalled()
  })

  it('si el modelo no lee nada útil de la foto: 422 con el aviso claro y el intento queda como fallido', async () => {
    generar.mockRejectedValue(new Error('sin contenido'))
    const res = await POST(pedido(FOTO, 'programa.jpg', 'image/jpeg'))
    expect(res.status).toBe(422)
    expect((await res.json()).error).toBe('No pudimos leer este archivo. Probá con un PDF con texto o pegá los temas.')
    expect(fail).toHaveBeenCalledTimes(1)
    expect(finish).not.toHaveBeenCalled()
  })

  it('LS240b · una excepción que se escapa después de abrir el guard cierra la fila con fail (no queda «pending»)', async () => {
    generar.mockResolvedValue({
      object: { materia: 'Álgebra', units: [{ name: 'Unidad 1', topics: [{ name: 'Lógica proposicional' }] }] },
      usage: { inputTokens: 10, outputTokens: 5 },
    } as never)
    finish.mockRejectedValueOnce(new Error('se cayó al cerrar'))
    const res = await POST(pedido(FOTO, 'programa.jpg', 'image/jpeg'))
    expect(res.status).toBe(500)
    expect(fail).toHaveBeenCalledTimes(1)
  })

  it('un PDF que ni se puede abrir sigue siendo 422 sin gastar IA', async () => {
    const res = await POST(pedido(Buffer.from('%PDF-1.4 roto'), 'roto.pdf', 'application/pdf'))
    expect(res.status).toBe(422)
    expect(guardia).not.toHaveBeenCalled()
  })

  it('otro tipo de archivo se rechaza con 400', async () => {
    const res = await POST(pedido(Buffer.from('x'), 'planilla.xlsx', 'application/octet-stream'))
    expect(res.status).toBe(400)
  })

  it('si el modelo no lee la foto: sin respaldo heurístico (no se llama a nada más) y el guard queda como fallido', async () => {
    generar.mockRejectedValue(new Error('sin contenido'))
    const res = await POST(pedido(JPG, 'programa.jpeg', 'image/jpeg'))
    expect(res.status).toBe(422)
    expect(generar).toHaveBeenCalledTimes(1)
    expect(fail).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['falso.png', 'image/png', JPG],
    ['falso.jpg', 'image/jpeg', PNG],
    ['falso.webp', 'image/webp', JPG],
    ['falso.pdf', 'application/pdf', Buffer.from('no soy un pdf')],
    ['falso.docx', MIME_DOCX, Buffer.from('no soy un zip')],
  ])('%s con bytes que no son del tipo: 400 sin abrir el guard ni gastar IA', async (nombre, tipo, bytes) => {
    const res = await POST(pedido(bytes, nombre, tipo))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe(LECTURA_DE_PROGRAMA.archivoNoCoincide)
    expect(guardia).not.toHaveBeenCalled()
    expect(generar).not.toHaveBeenCalled()
  })

  it('una foto de iPhone (HEIC) se rechaza con el consejo de sacarla en JPG', async () => {
    const res = await POST(pedido(Buffer.from('x'), 'foto.heic', 'image/heic'))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toContain('Si es una foto de iPhone, sacala en JPG o mandá una captura.')
    expect(guardia).not.toHaveBeenCalled()
  })

  it('un escaneo (PDF con sólo marcas «-- N of M --») va por la vía de archivo, no por la de texto', async () => {
    vi.resetModules()
    vi.doMock('@/lib/lectura-programa-server', async (original) => ({
      ...(await original<typeof import('@/lib/lectura-programa-server')>()),
      extraerTextoDePrograma: async () => ({ texto: '-- 1 of 3 --\n\n-- 2 of 3 --\n\n-- 3 of 3 --', paginas: 3 }),
    }))
    const { POST: POSTconMarcas } = await import('./route')
    generar.mockResolvedValue({
      object: { units: [{ name: 'Unidad 1', topics: [{ name: 'Tema' }] }] },
      usage: { inputTokens: 1, outputTokens: 1 },
    } as never)
    const res = await POSTconMarcas(pedido(Buffer.from('%PDF-1.4 escaneo'), 'escaneo.pdf', 'application/pdf'))
    vi.doUnmock('@/lib/lectura-programa-server')
    expect(res.status).toBe(200)
    const llamada = generar.mock.calls[0][0] as { prompt?: string; messages?: { content: { type: string }[] }[] }
    expect(llamada.prompt).toBeUndefined()
    expect(llamada.messages?.[0].content.map((c) => c.type)).toEqual(['text', 'file'])
  })
})

describe('POST /api/curriculum/parse-program — LS381: el peso se mira antes de leer el pedido', () => {
  it('un pedido que declara más de 5 MB (más el formulario) da 413 sin abrir el guard', async () => {
    const res = await POST(new Request('http://localhost/api/curriculum/parse-program', { method: 'POST', body: 'x', headers: { 'content-length': String(6 * 1024 * 1024) } }))
    expect(res.status).toBe(413)
    expect(guardia).not.toHaveBeenCalled()
  })

  it('un archivo vacío no pasa la cabecera: 400 sin abrir el guard', async () => {
    const res = await POST(pedido(Buffer.alloc(0), 'vacio.pdf', 'application/pdf'))
    expect(res.status).toBe(400)
    expect(guardia).not.toHaveBeenCalled()
  })
})

describe('POST /api/curriculum/parse-program — EQC14.5: un PDF que pasa los topes', () => {
  it('422 con qué hacer, sin abrir el guard ni llamar a la IA', async () => {
    const res = await POST(pedido(pdfDePrueba({ paginas: 601 }), 'largo.pdf', 'application/pdf'))
    expect(res.status).toBe(422)
    expect((await res.json()).error).toContain('601 páginas')
    expect(guardia).not.toHaveBeenCalled()
    expect(generar).not.toHaveBeenCalled()
  })
})

describe('POST /api/curriculum/parse-program — EQC14.5: un PDF que pasa los topes', () => {
  it.each([
    [false, 'o pegá el texto.'],
    [true, 'Subí solo las páginas del programa.'],
  ])('sin dónde pegar (%s): termina en «%s»', async (sinPegar, final) => {
    const req = pedido(pdfDePrueba({ paginas: 601 }), 'largo.pdf', 'application/pdf')
    const fd = await req.formData()
    if (sinPegar) fd.append('sinPegar', '1')
    const res = await POST(new Request(req.url, { method: 'POST', body: fd }))
    expect(res.status).toBe(422)
    expect((await res.json()).error.endsWith(final)).toBe(true)
  })
})
