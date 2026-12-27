/**
 * BS6 · El texto de un PDF sin `pdf-parse`.
 *
 * `pdf-parse` carga pdfjs con `@napi-rs/canvas` para tener `DOMMatrix`, `Path2D` e `ImageData`. En Vercel (Node 24) ese
 * paquete nativo no está y la carga falla, así que cada PDF iba entero al modelo (más caro y más lento). Acá se usa
 * pdfjs directo, sólo para leer texto: sin worker, sin fuentes, sin `eval`, y con tres clases vacías para que el módulo
 * se pueda cargar (el texto no dibuja nada, así que no se usan).
 */

import { constants, inflateSync } from 'node:zlib'
import { PDF_MAXIMO_DE_PAGINAS, PdfDemasiadoGrande } from '@/lib/lectura-programa'

export interface TextoDePdf {
  texto: string
  paginas: number
}

type Global = Record<string, unknown>

/** Sólo lo que pdfjs pide al cargar. Si ya existe (canvas real, otro entorno), no se pisa. */
export function asegurarClasesDeDibujo(g: Global = globalThis as unknown as Global): void {
  for (const nombre of ['DOMMatrix', 'Path2D', 'ImageData']) {
    if (typeof g[nombre] === 'undefined') g[nombre] = class {}
  }
}

interface ItemDeTexto {
  str?: string
  hasEOL?: boolean
}

/** Los renglones de una página: lo que pdfjs marca como fin de línea es un salto. */
export function textoDeItems(items: ItemDeTexto[]): string {
  return items.map((i) => (i.str ?? '') + (i.hasEOL ? '\n' : '')).join('')
}

/**
 * EQC14.5 · Topes de lectura (los pide quien llama; sin ellos se lee entero), medidos: 300 páginas densas se leen en unos 2,5 s con menos de 200 MB.
 * `ms` corta entre páginas y entre tandas de texto. El contenido de una sola página no se puede cortar a mitad de camino
 * (pdfjs no suelta el hilo), así que lo que trae adentro se mide antes de abrirlo.
 */
export const TOPES_DE_PDF = {
  paginas: PDF_MAXIMO_DE_PAGINAS,
  ms: 20_000,
  bytesDeUnFlujo: 15 * 1024 * 1024,
  bytesDeFlujos: 100 * 1024 * 1024,
}
export type TopesDePdf = typeof TOPES_DE_PDF

/** Cuánto ocupa descomprimido lo que no es imagen. Cada flujo se infla con tope y se suelta: no se junta en memoria. */
function revisarContenido(buffer: Buffer, topes: TopesDePdf): void {
  let total = 0
  for (let i = buffer.indexOf('stream'); i !== -1; i = buffer.indexOf('stream', i + 6)) {
    let desde = i + 6
    if (buffer[desde] === 0x0d) desde++
    if (buffer[desde] === 0x0a) desde++
    // Solo lo comprimido (cabecera zlib): lo demás ya está acotado por el peso del archivo.
    if (desde === i + 6 || buffer[desde] !== 0x78) continue
    const antes = buffer.toString('latin1', Math.max(0, i - 2048), i)
    if (/\/Subtype\s*\/Image\b/.test(antes.slice(antes.lastIndexOf(' obj')))) continue
    try {
      total += inflateSync(buffer.subarray(desde), { maxOutputLength: topes.bytesDeUnFlujo, finishFlush: constants.Z_SYNC_FLUSH }).length
    } catch (error) {
      if ((error as { code?: string }).code === 'ERR_BUFFER_TOO_LARGE') throw new PdfDemasiadoGrande('contenido')
      continue // no era un flujo comprimido, o está dañado: que lo decida pdfjs
    }
    if (total > topes.bytesDeFlujos) throw new PdfDemasiadoGrande('contenido')
  }
}

export async function extraerTextoDePdf(
  buffer: Buffer | Uint8Array,
  topes: TopesDePdf | null = null,
  reloj: () => number = Date.now,
): Promise<TextoDePdf> {
  if (topes) revisarContenido(Buffer.from(buffer.buffer, buffer.byteOffset, buffer.byteLength), topes)
  asegurarClasesDeDibujo()
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  // pdfjs busca el «worker» en esta variable global antes de intentar abrir un archivo: así no hay ruta que resolver.
  const g = globalThis as unknown as Global
  if (!g.pdfjsWorker) g.pdfjsWorker = await import('pdfjs-dist/legacy/build/pdf.worker.mjs')

  // Una copia: pdfjs se queda con el arreglo y lo transfiere.
  const data = new Uint8Array(buffer.byteLength)
  data.set(buffer)
  const tarea = pdfjs.getDocument({ data, disableFontFace: true, isEvalSupported: false, useSystemFonts: false, verbosity: 0 })
  const hasta = topes ? reloj() + topes.ms : Infinity
  const controlarElTiempo = () => {
    if (topes && reloj() > hasta) throw new PdfDemasiadoGrande('tiempo')
  }
  const documento = await tarea.promise
  try {
    if (topes && documento.numPages > topes.paginas) throw new PdfDemasiadoGrande('paginas', documento.numPages)
    const paginas: string[] = []
    for (let n = 1; n <= documento.numPages; n++) {
      controlarElTiempo()
      const pagina = await documento.getPage(n)
      // Lo mismo que getTextContent, de a tandas: así se puede dejar una página por la mitad.
      const lector = pagina.streamTextContent().getReader()
      const items: ItemDeTexto[] = []
      try {
        for (;;) {
          const { done, value } = await lector.read()
          if (done) break
          for (const item of value.items as ItemDeTexto[]) items.push(item)
          controlarElTiempo()
        }
      } catch (error) {
        await lector.cancel(new pdfjs.AbortException('tope de lectura')).catch(() => {})
        throw error
      }
      controlarElTiempo()
      paginas.push(textoDeItems(items).trim())
      pagina.cleanup()
    }
    return { texto: paginas.join('\n\n').trim(), paginas: documento.numPages }
  } finally {
    await documento.destroy()
  }
}
