import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MIME_DOC, MIME_DOCX, revisarZip } from './lectura-programa'
import { extraerTextoDePrograma, revisarZipDescomprimiendo } from './lectura-programa-server'
import { revisarOle, TOPES_DE_WORD } from './revisar-doc'
import { docDeWord, zipSintetico } from '@/tests/archivos-sinteticos'

/** EQC10.7 · Topes para que leer un Word no pida memoria ni tiempo sin medida. */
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

const FIN_DE_FILA = 0x2417
const BORRADO = 0x0800
const filas = { corridas: [{ desde: 1030, hasta: 1032, codigos: [FIN_DE_FILA] }] }

describe('EQC10.7 · imágenes de un .docx', () => {
  it('no se leen: una imagen repetida no multiplica la memoria', async () => {
    await extraerTextoDePrograma(zipSintetico([{ nombre: 'word/document.xml', datos: Buffer.from('<w/>') }]), MIME_DOCX)
    const { convertImage } = librerias.mammoth.mock.calls[0][1]
    const leer = vi.fn()
    expect(await convertImage({ readAsBase64String: leer, read: leer })).toEqual({ src: '' })
    expect(leer).not.toHaveBeenCalled()
  })
})

describe('EQC10.7 · tope del XML de un .docx', () => {
  const zip = (nombre: string, datos: string) => zipSintetico([{ nombre, datos: Buffer.from(datos) }])

  it('el XML tiene un tope propio', () => {
    const texto = `<a>${'x'.repeat(2000)}</a>`
    for (const nombre of ['word/document.xml', 'word/_rels/x.rels', 'word/parte.bin']) {
      expect(revisarZipDescomprimiendo(zip(nombre, texto), { xml: 1000 })).toMatchObject({ ok: false })
      expect(revisarZipDescomprimiendo(zip(nombre, texto), { xml: 3000 })).toEqual({ ok: true })
    }
  })

  it('las imágenes no cuentan como XML, ni sus bytes como etiquetas', () => {
    const gris = Buffer.concat([Buffer.from('BM'), Buffer.alloc(2000, 0x3c), Buffer.alloc(2000, 0x3d)])
    expect(revisarZipDescomprimiendo(zipSintetico([{ nombre: 'word/media/i.bmp', datos: gris }]), { xml: 1000, etiquetas: 10, peso: 30 })).toEqual({ ok: true })
  })

  it('una parte que Word lee como texto tiene que ser .xml', async () => {
    const parte = 'word/media/i.png'
    const rels = `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="${parte}"/></Relationships>`
    const bytes = zipSintetico([{ nombre: '_rels/.rels', datos: Buffer.from(rels) }, { nombre: parte, datos: Buffer.from('<w/>') }])
    await expect(extraerTextoDePrograma(bytes, MIME_DOCX)).rejects.toThrow(/no seguro/)
    expect(librerias.mammoth).not.toHaveBeenCalled()
  })

  it('los nombres de las entradas no se repiten ni dan vueltas', () => {
    const w = Buffer.from('<w/>')
    for (const nombres of [['word/a.xml', 'word/a.xml'], ['word/./a.xml'], ['word/x/../a.xml']]) {
      expect(revisarZip(zipSintetico(nombres.map((nombre) => ({ nombre, datos: w }))))).toMatchObject({ ok: false })
    }
    expect(revisarZip(zipSintetico([{ nombre: 'word/', datos: Buffer.alloc(0) }, { nombre: 'word/a.xml', datos: w }]))).toEqual({ ok: true })
  })

  it('la cantidad de etiquetas tiene el suyo', () => {
    const bytes = zip('word/document.xml', `<a>${'<b/>'.repeat(100)}</a>`)
    expect(revisarZipDescomprimiendo(bytes, { etiquetas: 100 })).toMatchObject({ ok: false })
    expect(revisarZipDescomprimiendo(bytes, { etiquetas: 110 })).toEqual({ ok: true })
  })

  it('y los atributos pesan, con comillas o sin ellas', () => {
    for (const atributo of [' c="1"', ' c', "\n\tc='1'", '\u0080c']) {
      const bytes = zip('word/document.xml', `<a>${`<b${atributo}/>`.repeat(100)}</a>`)
      // 102 etiquetas pesan 306; los 100 atributos, 100 o más.
      expect(revisarZipDescomprimiendo(bytes, { peso: 390 })).toMatchObject({ ok: false })
      expect(revisarZipDescomprimiendo(bytes, { peso: 600 })).toEqual({ ok: true })
    }
  })
})

describe('EQC10.7 · tope de las tablas de un .doc', () => {
  const texto = 'Unidad 1. Fracciones\r'
  const sano = docDeWord({ texto, parrafos: filas, caracteres: { corridas: [{ desde: 1036, hasta: 1038, codigos: [BORRADO] }] } })

  it('uno con filas de tabla y borrados pasa', () => {
    expect(revisarOle(sano)).toEqual({ ok: true })
  })

  it.each([
    ['trozos de texto que no entran en el flujo', docDeWord({ texto, trozos: Array.from({ length: 900 }, () => ({ desde: 1024, largo: texto.length })) })],
    ['un trozo que se sale del flujo', docDeWord({ texto, trozos: [{ desde: 1024, largo: 1_000_000 }] })],
    ['una página de formato de párrafo usada de nuevo', docDeWord({ texto, parrafos: { ...filas, repetir: 2 } })],
    ['una página de formato de carácter usada de nuevo', docDeWord({ texto, caracteres: { ...filas, repetir: 2 } })],
    ['campos que piden demasiado trabajo', docDeWord({ texto: '\x13' + 'a'.repeat(100_000), largoDelWord: 102_400 })],
  ])('%s: no llega a word-extractor', async (_caso, bytes) => {
    expect(revisarOle(bytes)).toMatchObject({ ok: false })
    await expect(extraerTextoDePrograma(bytes, MIME_DOC)).rejects.toThrow(/no seguro/)
    expect(librerias.word).not.toHaveBeenCalled()
  })

  it('cada reemplazo cuesta un mínimo, por corto que sea el texto', () => {
    expect(revisarOle(sano, { ...TOPES_DE_WORD, trabajo: 1_500 })).toMatchObject({ ok: false })
    expect(revisarOle(sano, { ...TOPES_DE_WORD, trabajo: 10_000 })).toEqual({ ok: true })
  })

  it('el trabajo total tiene tope: filas, borrados, encabezados y campos anidados', () => {
    const conCampos = docDeWord({ texto: '\x13\x13\x13 campo \x15\x15\x15'.repeat(3) })
    const conEncabezados = docDeWord({ texto, ccpText: 0, encabezados: [0, 20, 0, 20, 0, 20] })
    for (const bytes of [sano, conCampos, conEncabezados]) {
      expect(revisarOle(bytes)).toEqual({ ok: true })
      expect(revisarOle(bytes, { ...TOPES_DE_WORD, trabajo: 10 })).toMatchObject({ ok: false })
    }
  })
})
