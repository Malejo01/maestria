import { inflateRawSync } from 'node:zlib'
import type { FilePart, ImagePart } from 'ai'
import {
  esImagen,
  MIME_DOC,
  MIME_DOCX,
  MIME_PDF,
  normalizarMimeDePrograma,
  recorrerZip,
  revisarOle,
  ZIP_MAXIMO_DESCOMPRIMIDO_BYTES,
} from '@/lib/lectura-programa'
import { extraerTextoDePdf } from '@/lib/pdf-texto'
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
async function leerPdf(buffer: Buffer): Promise<PdfLeido> {
  return extraerTextoDePdf(buffer)
}

/**
 * EQC10.5 · El tamaño que declara un zip puede mentir: se descomprime cada entrada, sin guardar el resultado, y se corta
 * cuando el total real pasa el tope. Los datos se ubican como los ubica JSZip (por el encabezado local).
 */
export function revisarZipDescomprimiendo(buffer: Buffer, tope = ZIP_MAXIMO_DESCOMPRIMIDO_BYTES): { ok: true } | { ok: false; motivo: string } {
  const zip = recorrerZip(buffer)
  if (!zip.ok) return zip
  const no = (motivo: string) => ({ ok: false as const, motivo })
  let total = 0
  let leido = 0
  for (const { metodo, comprimido, local } of zip.entradas) {
    if (local + 30 > buffer.length || buffer.readUInt32LE(local) !== 0x04034b50) return no('entrada ilegible')
    const inicio = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28)
    leido += comprimido
    // Más datos comprimidos que archivo: varias entradas apuntan a los mismos bytes.
    if (inicio + comprimido > buffer.length || leido > buffer.length) return no('datos fuera de rango o repetidos')
    if (metodo === 0) total += comprimido
    else if (metodo !== 8) return no('compresión desconocida')
    else if (comprimido > 0) {
      try {
        total += inflateRawSync(buffer.subarray(inicio, inicio + comprimido), { maxOutputLength: Math.max(1, tope - total) }).length
      } catch {
        return no('no se puede descomprimir dentro del tope')
      }
    }
    if (total > tope) return no('descomprimido demasiado grande')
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
  const mammoth = await import('mammoth')
  // EQC10.1: las reglas de estilo que trae el propio archivo no se leen: con una armada a propósito, mammoth se cuelga (GHSA-fp33-4hh4-xjj5).
  const result = await mammoth.convertToHtml({ buffer }, { includeEmbeddedStyleMap: false })
  return textoDeHtmlDeWord(result.value || '').trim()
}

async function leerDoc(buffer: Buffer): Promise<string> {
  // EQC10.5: word-extractor mira los primeros bytes, no el nombre: un .docx llamado .doc también se lee, y se revisa como zip.
  const revision = buffer[0] === 0x50 && buffer[1] === 0x4b ? revisarZipDescomprimiendo(buffer) : revisarOle(buffer)
  if (!revision.ok) throw new Error(`doc no seguro: ${revision.motivo}`)
  const wordExtractorModule = await import('word-extractor')
  const WordExtractor = wordExtractorModule.default
  const extractor = new WordExtractor()
  const document = await extractor.extract(buffer)
  return String(document.getBody() || '').trim()
}

/**
 * El texto del archivo. Una imagen no tiene texto que extraer acá: devuelve
 * vacío y la lee el modelo. Lanza si el parser falla; quien llama decide si
 * eso es un 422 (Word roto) o si el archivo igual puede ir al modelo (PDF).
 */
export async function extraerTextoDePrograma(buffer: Buffer, mimeType: string): Promise<PdfLeido> {
  if (mimeType === MIME_PDF) return leerPdf(buffer)
  if (mimeType === MIME_DOCX) return { texto: await leerDocx(buffer), paginas: 0 }
  if (mimeType === MIME_DOC) return { texto: await leerDoc(buffer), paginas: 0 }
  return { texto: '', paginas: 0 }
}

/** El archivo como parte de un mensaje al modelo: una imagen como imagen, un PDF como archivo. */
export function parteDelArchivo(buffer: Buffer, mimeType: string): ImagePart | FilePart {
  if (esImagen(mimeType)) return { type: 'image', image: buffer, mediaType: mimeType }
  return { type: 'file', data: buffer, mediaType: MIME_PDF }
}
