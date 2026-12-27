import { beforeEach, describe, expect, it, vi } from 'vitest'
import JSZip from 'jszip'
import { MIME_DOC, MIME_DOCX, revisarOle, revisarZip } from './lectura-programa'
import { extraerTextoDePrograma } from './lectura-programa-server'
import { conArbolExponencial, docSintetico, zipSintetico } from '@/tests/archivos-sinteticos'

/**
 * EQC10.5 · Archivos armados que cuelgan o tumban el proceso. Las librerías van simuladas: acá se prueba que el archivo
 * no les llega. Que word-extractor se cuelga con ellos se comprobó aparte, en un proceso con tope de memoria y de tiempo.
 */
const librerias = vi.hoisted(() => ({ word: vi.fn(), mammoth: vi.fn() }))
vi.mock('word-extractor', () => ({
  default: class {
    extract = librerias.word
  },
}))
vi.mock('mammoth', () => ({ convertToHtml: librerias.mammoth }))

beforeEach(() => {
  librerias.word.mockReset().mockResolvedValue({ getBody: () => 'texto' })
  librerias.mammoth.mockReset().mockResolvedValue({ value: '<p>texto</p>' })
})

const rechazaSinLlamar = async (bytes: Buffer, mime: string) => {
  await expect(extraerTextoDePrograma(bytes, mime)).rejects.toThrow(/no seguro/)
  expect(librerias.word).not.toHaveBeenCalled()
  expect(librerias.mammoth).not.toHaveBeenCalled()
}

const conMsatGigante = () => {
  const b = docSintetico()
  b.writeInt32LE(110, 44)
  b.writeInt32LE(1, 68)
  b.writeInt32LE(0x7fffffff, 72)
  return b
}

describe('EQC10.5 · .doc armado', () => {
  it.each([
    ['ciclo en la cadena de WordDocument', docSintetico({ sat: (s) => (s[9] = 2) })],
    ['ciclo en la cadena del directorio', docSintetico({ sat: (s) => { s[1] = 12; s[12] = 1 } })],
    ['ciclo en la cadena de la tabla', docSintetico({ sat: (s) => (s[17] = 10) })],
    ['ciclo en el mini flujo (SSAT)', docSintetico({ tablaChica: true, ssat: (s) => { s[0] = 1; s[1] = 0 } })],
    ['ciclo en la cadena de la SSAT', docSintetico({ tablaChica: true, sat: (s) => { s[10] = 12; s[12] = 10 } })],
    ['un índice fuera del archivo', docSintetico({ sat: (s) => (s[9] = 5000) })],
    ['una MSAT de dos mil millones de sectores', conMsatGigante()],
    ['un árbol de directorio que se visita dos veces', conArbolExponencial(40)],
  ])('%s: no llega a word-extractor', async (_caso, bytes) => {
    expect(revisarOle(bytes)).toMatchObject({ ok: false })
    await rechazaSinLlamar(bytes, MIME_DOC)
  })

  it('uno sano pasa, con la tabla normal y en el mini flujo', async () => {
    for (const tablaChica of [false, true]) {
      expect(revisarOle(docSintetico({ tablaChica }))).toEqual({ ok: true })
      expect(await extraerTextoDePrograma(docSintetico({ tablaChica }), MIME_DOC)).toMatchObject({ texto: 'texto' })
    }
  })

  it('un sector que se apunta a sí mismo lo corta word-extractor: no se rechaza', () => {
    expect(revisarOle(docSintetico({ sat: (s) => (s[9] = 9) }))).toEqual({ ok: true })
  })

  it('algo que no es OLE ni zip se rechaza; un zip con nombre .doc pasa por la revisión del zip', async () => {
    await rechazaSinLlamar(Buffer.from('cualquier cosa'), MIME_DOC)
    await rechazaSinLlamar(zipSintetico([{ nombre: 'a.xml', datos: Buffer.from('<a/>') }], { cantidad: 0 }), MIME_DOC)
    await extraerTextoDePrograma(zipSintetico([{ nombre: 'a.xml', datos: Buffer.from('<a/>') }]), MIME_DOC)
    expect(librerias.word).toHaveBeenCalledTimes(1)
  })
})

describe('EQC10.5 · .docx armado', () => {
  const chica = [{ nombre: 'word/document.xml', datos: Buffer.from('<w/>') }]

  it('declarar cero entradas no saltea la revisión: JSZip las lee igual', async () => {
    const bytes = zipSintetico(chica, { cantidad: 0 })
    expect(Object.keys((await JSZip.loadAsync(bytes)).files)).toEqual(['word/document.xml'])
    expect(revisarZip(bytes)).toMatchObject({ ok: false })
    await rechazaSinLlamar(bytes, MIME_DOCX)
  })

  it('bytes antepuestos', async () => {
    const bytes = zipSintetico(chica, { antepuesto: 100 })
    expect(Object.keys((await JSZip.loadAsync(bytes)).files)).toHaveLength(1)
    await rechazaSinLlamar(bytes, MIME_DOCX)
  })

  it('el tamaño declarado miente: se mide descomprimiendo, con tope para el total', async () => {
    const mega = Buffer.alloc(1024 * 1024)
    const bytes = zipSintetico([{ nombre: 'a', datos: mega, declarado: 10 }, { nombre: 'b', datos: mega, declarado: 10 }])
    expect(revisarZip(bytes)).toEqual({ ok: true })
    const { revisarZipDescomprimiendo } = await import('./lectura-programa-server')
    expect(revisarZipDescomprimiendo(bytes, 1024 * 1024 + 10)).toMatchObject({ ok: false })
    expect(revisarZipDescomprimiendo(bytes, 3 * 1024 * 1024)).toEqual({ ok: true })
  })

  it('un docx sano llega a mammoth', async () => {
    await extraerTextoDePrograma(zipSintetico(chica), MIME_DOCX)
    expect(librerias.mammoth).toHaveBeenCalledTimes(1)
  })
})
