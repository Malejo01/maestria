import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getTeacherViewer, sqlMock, guard, guardAiCall, leerExamen } = vi.hoisted(() => {
  const guard = { ok: true as const, finish: vi.fn(), fail: vi.fn(), alRespaldo: undefined }
  return { getTeacherViewer: vi.fn(), sqlMock: vi.fn(), guard, guardAiCall: vi.fn(), leerExamen: vi.fn() }
})
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall }))
vi.mock('@/lib/modelos-ia', () => ({ modeloPara: () => ({ modelo: {} }) }))
const { captureFileParsingFailure } = vi.hoisted(() => ({ captureFileParsingFailure: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn(), captureFileParsingFailure }))
// La lectura del texto queda de verdad: es la que aplica los topes antes del cupo.
vi.mock('@/lib/extraer-preguntas-server', async (original) => ({ ...(await original<typeof import('@/lib/extraer-preguntas-server')>()), leerExamen, llamadaDeExtraccion: () => vi.fn() }))

import { POST } from './route'
import { docxConBomba } from '@/tests/docx-bomba'
import { pdfDePrueba } from '@/tests/pdf-sintetico'
import { mensajeDePdfGrande, PdfDemasiadoGrande, revisarZip } from '@/lib/lectura-programa'
import { EXAMEN_VIEJO } from '@/lib/textos'

const pedido = (archivo: File | null, materiaId: string | null = '7') => {
  const f = new FormData()
  if (archivo) f.set('archivo', archivo)
  if (materiaId) f.set('materiaId', materiaId)
  return new Request('http://localhost/x', { method: 'POST', body: f })
}
const examen = () => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])], 'examen.png', { type: 'image/png' })
const SALIDA = {
  preguntas: [
    { tipo: 'multiple_choice', enunciado: '¿2+2?', opciones: ['3', '4'], indiceCorrecta: 1, verdadero: null, numero: null, tolerancia: null, respuestaModelo: null, rubrica: null, explicacion: null, tema: 'Sumas' },
    { tipo: 'otro', enunciado: 'Uní', opciones: null, indiceCorrecta: null, verdadero: null, numero: null, tolerancia: null, respuestaModelo: null, rubrica: null, explicacion: null, tema: null },
  ],
}

beforeEach(() => {
  vi.clearAllMocks()
  getTeacherViewer.mockResolvedValue({ id: 'd1', email: 'd@x.test' })
  sqlMock.mockResolvedValue([{ id: 7, units: [{ name: 'U1', topics: [{ name: 'Sumas' }] }] }])
  guardAiCall.mockResolvedValue(guard)
  leerExamen.mockResolvedValue({ ok: true, salida: SALIDA, usage: { inputTokens: 100, outputTokens: 50 } })
})

describe('POST /api/teacher/banco/examen-viejo/leer (BB1)', () => {
  it('sólo docentes', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await POST(pedido(examen()))).status).toBe(403)
    expect(guardAiCall).not.toHaveBeenCalled()
  })
  it('valida archivo, materia y tipo antes de gastar IA', async () => {
    expect((await POST(pedido(null))).status).toBe(400)
    expect((await POST(pedido(examen(), null))).status).toBe(400)
    expect((await POST(pedido(new File(['x'], 'a.exe', { type: 'application/x-msdownload' })))).status).toBe(415)
    expect(guardAiCall).not.toHaveBeenCalled()
  })
  it('corta antes del cupo lo que pesa de más o no es lo que dice ser', async () => {
    const falso = new File([new Uint8Array([1, 2, 3, 4])], 'examen.pdf', { type: 'application/pdf' })
    expect((await POST(pedido(falso))).status).toBe(422)
    const grande = new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'examen.png', { type: 'image/png' })
    expect((await POST(pedido(grande))).status).toBe(413)
    expect(guardAiCall).not.toHaveBeenCalled()
  })
  it('la materia tiene que ser del docente', async () => {
    sqlMock.mockResolvedValue([])
    expect((await POST(pedido(examen()))).status).toBe(404)
    expect(guardAiCall).not.toHaveBeenCalled()
  })
  it('usa el cupo nuevo, devuelve candidatas con el tema y anota el uso', async () => {
    const res = await POST(pedido(examen()))
    expect(res.status).toBe(200)
    expect(guardAiCall).toHaveBeenCalledWith(expect.objectContaining({ bucket: 'extraccion_examen', uso: 'extraer_preguntas', actor: 'docente' }))
    const cuerpo = await res.json()
    expect(cuerpo.candidatas).toHaveLength(1)
    expect(cuerpo.candidatas[0]).toMatchObject({ tema: 'Sumas', revisar: [] })
    expect(cuerpo.salteadas).toHaveLength(1)
    expect(guard.finish).toHaveBeenCalledWith({ inputTokens: 100, outputTokens: 50 })
  })
  it('sin cupo, la respuesta del guard (429) y no se lee nada', async () => {
    guardAiCall.mockResolvedValue({ ok: false, response: Response.json({ error: 'límite' }, { status: 429 }) })
    expect((await POST(pedido(examen()))).status).toBe(429)
    expect(leerExamen).not.toHaveBeenCalled()
  })
  it('un archivo ilegible o una IA que no responde dejan el intento como fallido', async () => {
    leerExamen.mockResolvedValue({ ok: false, motivo: 'ilegible' })
    expect((await POST(pedido(examen()))).status).toBe(422)
    leerExamen.mockResolvedValue({ ok: false, motivo: 'sin_respuesta' })
    expect((await POST(pedido(examen()))).status).toBe(502)
    expect(guard.fail).toHaveBeenCalledTimes(2)
  })
})

describe('POST /api/teacher/banco/examen-viejo/leer — LS381', () => {
  it('un pedido que declara más de 4 MB (más el formulario) da 413 sin leerlo ni abrir el guard', async () => {
    const res = await POST(new Request('http://localhost/x', { method: 'POST', body: 'x', headers: { 'content-length': String(6 * 1024 * 1024) } }))
    expect(res.status).toBe(413)
    expect(guardAiCall).not.toHaveBeenCalled()
  })

  it.each([
    ['vacío', new File([], 'examen.pdf', { type: 'application/pdf' })],
    ['un .docx que en realidad es texto', new File(['hola, esto no es un zip'], 'examen.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })],
    ['un .docx que empieza con PK pero no es un zip de verdad', new File([new Uint8Array([0x50, 0x4b, 3, 4, 9, 9, 9, 9, 9, 9])], 'examen.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })],
    ['un .png que es un PDF', new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 1, 2, 3])], 'examen.png', { type: 'image/png' })],
  ])('%s: se corta antes del cupo y de la IA', async (_n, archivo) => {
    const res = await POST(pedido(archivo))
    expect([400, 415, 422]).toContain(res.status)
    expect(guardAiCall).not.toHaveBeenCalled()
    expect(leerExamen).not.toHaveBeenCalled()
  })
})

describe('LS381 · una bomba de compresión en el examen', () => {
  it('un .docx con tamaño descomprimido de gigas da 422 antes del cupo y de la IA', async () => {
    const res = await POST(pedido(new File([new Uint8Array(docxConBomba())], 'bomba.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })))
    expect(res.status).toBe(422)
    expect(guardAiCall).not.toHaveBeenCalled()
    expect(leerExamen).not.toHaveBeenCalled()
  })
})

describe('L26-b · los topes al leer el PDF del examen', () => {
  const pdf = (paginas: number) => new File([new Uint8Array(pdfDePrueba({ paginas }))], 'examen.pdf', { type: 'application/pdf' })
  const mensaje = mensajeDePdfGrande(new PdfDemasiadoGrande('paginas', 601), EXAMEN_VIEJO.seguirConMenos)

  it('601 páginas: 422 con el texto, sin abrir el uso de IA ni llamar al modelo', async () => {
    const res = await POST(pedido(pdf(601)))
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ error: mensaje })
    expect(guardAiCall).not.toHaveBeenCalled()
    expect(leerExamen).not.toHaveBeenCalled()
  })
  it('un PDF chico pasa, con lo ya leído', async () => {
    expect((await POST(pedido(pdf(1)))).status).toBe(200)
    expect(leerExamen).toHaveBeenCalledWith(expect.objectContaining({ leido: expect.objectContaining({ ok: true, paginas: 1, texto: expect.stringContaining('Unidad 1') }) }))
  })
  it('si el tope salta con el uso ya abierto, se cierra como fallido', async () => {
    leerExamen.mockResolvedValue({ ok: false, motivo: 'pdf_grande', mensaje })
    const res = await POST(pedido(examen()))
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ error: mensaje })
    expect(guard.fail).toHaveBeenCalledTimes(1)
    expect(guard.finish).not.toHaveBeenCalled()
  })
})

/** Un zip de verdad con un solo archivo de texto: la revisión previa lo acepta y el lector de Word no. */
function zipSinDocumento(): Uint8Array<ArrayBuffer> {
  const nombre = Buffer.from('hola.txt')
  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0)
  local.writeUInt16LE(nombre.length, 26)
  const central = Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50, 0)
  central.writeUInt16LE(nombre.length, 28)
  const fin = Buffer.alloc(22)
  fin.writeUInt32LE(0x06054b50, 0)
  fin.writeUInt16LE(1, 8)
  fin.writeUInt16LE(1, 10)
  fin.writeUInt32LE(central.length + nombre.length, 12)
  fin.writeUInt32LE(local.length + nombre.length, 16)
  return new Uint8Array(Buffer.concat([local, nombre, central, nombre, fin]))
}

describe('L26-b · lo que no se puede leer no gasta cupo y queda registrado', () => {
  const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

  it('un Word roto (un zip sano que no es un Word) da 422 antes del cupo y de la IA', async () => {
    const sano = zipSinDocumento()
    expect(revisarZip(sano).ok).toBe(true)
    const res = await POST(pedido(new File([sano], 'roto.docx', { type: DOCX })))
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ error: EXAMEN_VIEJO.errores.ilegible })
    expect(guardAiCall).not.toHaveBeenCalled()
    expect(leerExamen).not.toHaveBeenCalled()
  })

  it('el PDF grande queda registrado, sin el nombre del archivo', async () => {
    const bytes = new Uint8Array(pdfDePrueba({ paginas: 601 }))
    await POST(pedido(new File([bytes], 'examen.pdf', { type: 'application/pdf' })))
    expect(captureFileParsingFailure).toHaveBeenCalledWith(expect.any(PdfDemasiadoGrande), { parser: 'pdf-parse', mimeType: 'application/pdf', sizeBytes: bytes.length })
  })
})
