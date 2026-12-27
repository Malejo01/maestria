import { beforeEach, describe, expect, it, vi } from 'vitest'
import JSZip from 'jszip'
import { MIME_DOC, MIME_DOCX, revisarZip } from './lectura-programa'
import { revisarOle } from './revisar-doc'
import { extraerTextoDePrograma } from './lectura-programa-server'
import { conArbolExponencial, docSintetico, zipSintetico } from '@/tests/archivos-sinteticos'

/**
 * EQC10.5 · Lo que no pasa la revisión no llega a las librerías, que van simuladas.
 */
const librerias = vi.hoisted(() => ({ word: vi.fn(), mammoth: vi.fn() }))
vi.mock('word-extractor', () => ({
  default: class {
    extract = librerias.word
  },
}))
vi.mock('mammoth', () => ({ convertToHtml: librerias.mammoth, images: { imgElement: (f: unknown) => f } }))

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
    ['cadena de sectores de WordDocument inválida', docSintetico({ sat: (s) => (s[9] = 2) })],
    ['cadena de sectores del directorio inválida', docSintetico({ sat: (s) => { s[1] = 12; s[12] = 1 } })],
    ['cadena de sectores de la tabla inválida', docSintetico({ sat: (s) => (s[17] = 10) })],
    ['cadena del mini flujo inválida', docSintetico({ tablaChica: true, ssat: (s) => { s[0] = 1; s[1] = 0 } })],
    ['cadena de la tabla corta inválida', docSintetico({ tablaChica: true, sat: (s) => { s[10] = 12; s[12] = 10 } })],
    ['un índice fuera del archivo', docSintetico({ sat: (s) => (s[9] = 5000) })],
    ['más sectores de los que tiene el archivo', conMsatGigante()],
    ['un directorio que no es un árbol', conArbolExponencial(40)],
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

  it('la cantidad de entradas tiene que coincidir', async () => {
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
    expect(revisarZipDescomprimiendo(bytes, { total: 1024 * 1024 + 10 })).toMatchObject({ ok: false })
    expect(revisarZipDescomprimiendo(bytes, { total: 3 * 1024 * 1024 })).toEqual({ ok: true })
  })

  it('un docx sano llega a mammoth', async () => {
    await extraerTextoDePrograma(zipSintetico(chica), MIME_DOCX)
    expect(librerias.mammoth).toHaveBeenCalledTimes(1)
  })
})
