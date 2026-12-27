import { inflateRawSync } from 'node:zlib'
import type { FilePart, ImagePart } from 'ai'
import {
  esImagen,
  MIME_DOC,
  MIME_DOCX,
  MIME_PDF,
  normalizarMimeDePrograma,
  recorrerZip,
  ZIP_MAXIMO_DE_ETIQUETAS,
  ZIP_MAXIMO_DE_PESO,
  ZIP_MAXIMO_DE_XML_BYTES,
  ZIP_MAXIMO_DESCOMPRIMIDO_BYTES,
} from '@/lib/lectura-programa'
import { prepararDoc } from '@/lib/revisar-doc'
import { extraerTextoDePdf, TOPES_DE_PDF } from '@/lib/pdf-texto'
import { textoDeHtmlDeWord } from '@/lib/html-de-word'

/**
 * La lectura del archivo de un programa, compartida por /api/teacher/programs/
 * extract y /guide (antes cada ruta tenía su copia). Qué camino se toma lo
 * decide lib/lectura-programa.ts; acá sólo se lee.
 *
 * No hay OCR local: una imagen o un PDF escaneado van enteros al modelo
 * (`parteDelArchivo`). `tesseract.js` se fue en I1.
 */

export { MIME_DOCX, MIME_DOC, normalizarMimeDePrograma }

export type ParserDePrograma = 'pdf-parse' | 'mammoth' | 'word-extractor' | 'modelo'

export function parserPara(mimeType: string): ParserDePrograma {
  if (mimeType === MIME_PDF) return 'pdf-parse'
  if (mimeType === MIME_DOCX) return 'mammoth'
  if (mimeType === MIME_DOC) return 'word-extractor'
  return 'modelo'
}

interface PdfLeido {
  texto: string
  /** 0 si la versión de pdf-parse no lo informa. */
  paginas: number
}

/** BS6: pdfjs directo (lib/pdf-texto.ts); `pdf-parse` no arranca en Vercel. */
async function leerPdf(buffer: Buffer, conTopes: boolean): Promise<PdfLeido> {
  return extraerTextoDePdf(buffer, conTopes ? TOPES_DE_PDF : null)
}

/** Cómo empiezan las imágenes que Word guarda adentro (PNG, JPEG, GIF, BMP, TIFF, EMF y WMF). */
const FIRMAS_DE_IMAGEN = ['89504e47', 'ffd8ff', '47494638', '424d', '49492a00', '4d4d002a', '01000000', 'd7cdc69a']
const esImagenIncrustada = (datos: Buffer) => {
  const comienzo = datos.toString('hex', 0, 4)
  return FIRMAS_DE_IMAGEN.some((f) => comienzo.startsWith(f))
}

/**
 * Las etiquetas («<») y lo que puede ser un atributo: cada palabra que empieza después de un espacio o de unas comillas, tenga
 * o no «=». Cuenta de más (las palabras del texto) y nunca de menos. Los espacios son los que admite el lector de XML.
 */
function contarMarcas(datos: Buffer): { etiquetas: number; atributos: number } {
  let etiquetas = 0
  let atributos = 0
  let anterior = 0
  let previo = 0
  for (let i = 0; i < datos.length; i++) {
    const c = datos[i]
    if (c === 0x3c) etiquetas++
    else if (
      // Antes hay un espacio (o U+0080, que el lector trata igual) o unas comillas.
      (anterior <= 0x20 || anterior === 0x22 || anterior === 0x27 || (anterior === 0x80 && previo === 0xc2)) &&
      // Y este byte puede empezar un nombre: no es espacio, «=», «>», «/» ni comillas.
      c > 0x20 && c !== 0x3d && c !== 0x3e && c !== 0x2f && c !== 0x22 && c !== 0x27
    )
      atributos++
    previo = anterior
    anterior = c
  }
  return { etiquetas, atributos }
}

/**
 * EQC10.5 · El tamaño que declara un zip puede mentir: se descomprime cada entrada, sin guardar el resultado, y se corta
 * cuando el total real pasa el tope. Los datos se ubican como los ubica JSZip (por el encabezado local).
 *
 * EQC10.7 · El XML tiene topes propios, mucho menores: leerlo pide cientos de veces su tamaño en memoria. Las imágenes no
 * cuentan: no se leen, y sus bytes no dicen nada (un dibujo gris está lleno de «<»).
 */
export function revisarZipDescomprimiendo(
  buffer: Buffer,
  {
    total: tope = ZIP_MAXIMO_DESCOMPRIMIDO_BYTES,
    xml: topeDeXml = ZIP_MAXIMO_DE_XML_BYTES,
    etiquetas: topeDeEtiquetas = ZIP_MAXIMO_DE_ETIQUETAS,
    peso: topeDePeso = ZIP_MAXIMO_DE_PESO,
  } = {},
): { ok: true } | { ok: false; motivo: string } {
  const zip = recorrerZip(buffer)
  if (!zip.ok) return zip
  const no = (motivo: string) => ({ ok: false as const, motivo })
  let total = 0
  let leido = 0
  let xml = 0
  let etiquetas = 0
  let atributos = 0
  for (const { nombre: central, metodo, comprimido, local } of zip.entradas) {
    if (local + 30 > buffer.length || buffer.readUInt32LE(local) !== 0x04034b50) return no('entrada ilegible')
    const inicio = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28)
    leido += comprimido
    // Más datos comprimidos que archivo: varias entradas apuntan a los mismos bytes.
    if (inicio + comprimido > buffer.length || leido > buffer.length) return no('datos fuera de rango o repetidos')
    let datos = buffer.subarray(inicio, inicio + comprimido)
    if (metodo !== 0 && metodo !== 8) return no('compresión desconocida')
    if (metodo === 8 && comprimido > 0) {
      try {
        datos = inflateRawSync(datos, { maxOutputLength: Math.max(1, tope - total) })
      } catch {
        return no('no se puede descomprimir dentro del tope')
      }
    }
    total += datos.length
    if (total > tope) return no('descomprimido demasiado grande')
    // JSZip toma el nombre del encabezado local: tiene que ser el mismo que el del directorio.
    const nombre = buffer.subarray(local + 30, local + 30 + buffer.readUInt16LE(local + 26))
    if (!nombre.equals(central)) return no('dos nombres para una entrada')
    if (!/\.(xml|rels)$/i.test(nombre.toString('latin1')) && esImagenIncrustada(datos)) continue
    xml += datos.length
    if (xml > topeDeXml) return no('XML demasiado grande')
    const contado = contarMarcas(datos)
    etiquetas += contado.etiquetas
    atributos += contado.atributos
    if (etiquetas > topeDeEtiquetas || etiquetas * 3 + atributos > topeDePeso) return no('demasiadas etiquetas y atributos')
  }
  return { ok: true }
}

/**
 * I3: como HTML y no como texto crudo. `extractRawText` aplana las tablas y
 * mezcla las columnas; así cada fila llega como `celda | celda | celda`.
 */
async function leerDocx(buffer: Buffer): Promise<string> {
  // LS286: una bomba de compresión no llega a mammoth (el llamador lo trata como un Word que no se pudo leer: 422).
  const zip = revisarZipDescomprimiendo(buffer)
  if (!zip.ok) throw new Error(`docx no seguro: ${zip.motivo}`)
  // EQC10.7: lo que mammoth va a leer como XML (según el propio documento) tiene que llamarse .xml: así pasó por los topes.
  const { openArrayBuffer } = await import('mammoth/lib/zipfile')
  const { _findPartPaths } = await import('mammoth/lib/docx/docx-reader')
  const partes = Object.values(await _findPartPaths(await openArrayBuffer(buffer)))
  if (!partes.every((parte) => /\.xml$/i.test(parte))) throw new Error('docx no seguro: una parte que no es XML')
  const mammoth = await import('mammoth')
  // EQC10.1: las reglas de estilo que trae el propio archivo no se leen: con una armada a propósito, mammoth se cuelga (GHSA-fp33-4hh4-xjj5).
  // EQC10.7: solo se usa el texto. Las imágenes no se leen: una repetida no multiplica la memoria.
  const result = await mammoth.convertToHtml({ buffer }, { includeEmbeddedStyleMap: false, convertImage: mammoth.images.imgElement(async () => ({ src: '' })) })
  return textoDeHtmlDeWord(result.value || '').trim()
}

async function leerDoc(buffer: Buffer): Promise<string> {
  // EQC10.7: solo OLE (todas las rutas exigen su cabecera para un .doc); lo demás que sabe abrir la librería no se le pasa.
  // EQC10.8: la copia preparada solo difiere cuando la librería iba a borrar texto que no está borrado.
  const revision = prepararDoc(buffer)
  if (!revision.ok) throw new Error(`doc no seguro: ${revision.motivo}`)
  const wordExtractorModule = await import('word-extractor')
  const WordExtractor = wordExtractorModule.default
  const extractor = new WordExtractor()
  const document = await extractor.extract(Buffer.from(revision.bytes.buffer, revision.bytes.byteOffset, revision.bytes.byteLength))
  return String(document.getBody() || '').trim()
}

/**
 * El texto del archivo. Una imagen no tiene texto que extraer acá: devuelve
 * vacío y la lee el modelo. Lanza si el parser falla; quien llama decide si
 * eso es un 422 (Word roto) o si el archivo igual puede ir al modelo (PDF).
 *
 * EQC14.5 · Con `conTopes`, un PDF que los pasa lanza `PdfDemasiadoGrande`: quien los pide tiene que responder con
 * `mensajeDePdfGrande` y no mandarlo al modelo.
 */
export async function extraerTextoDePrograma(buffer: Buffer, mimeType: string, { conTopes = false } = {}): Promise<PdfLeido> {
  if (mimeType === MIME_PDF) return leerPdf(buffer, conTopes)
  if (mimeType === MIME_DOCX) return { texto: await leerDocx(buffer), paginas: 0 }
  if (mimeType === MIME_DOC) return { texto: await leerDoc(buffer), paginas: 0 }
  return { texto: '', paginas: 0 }
}

/** El archivo como parte de un mensaje al modelo: una imagen como imagen, un PDF como archivo. */
export function parteDelArchivo(buffer: Buffer, mimeType: string): ImagePart | FilePart {
  if (esImagen(mimeType)) return { type: 'image', image: buffer, mediaType: mimeType }
  return { type: 'file', data: buffer, mediaType: MIME_PDF }
}
