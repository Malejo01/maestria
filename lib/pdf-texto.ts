/**
 * BS6 · El texto de un PDF sin `pdf-parse`.
 *
 * `pdf-parse` carga pdfjs con `@napi-rs/canvas` para tener `DOMMatrix`, `Path2D` e `ImageData`. En Vercel (Node 24) ese
 * paquete nativo no está y la carga falla, así que cada PDF iba entero al modelo (más caro y más lento). Acá se usa
 * pdfjs directo, sólo para leer texto: sin worker, sin fuentes, sin `eval`, y con tres clases vacías para que el módulo
 * se pueda cargar (el texto no dibuja nada, así que no se usan).
 */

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

export async function extraerTextoDePdf(buffer: Buffer | Uint8Array): Promise<TextoDePdf> {
  asegurarClasesDeDibujo()
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  // pdfjs busca el «worker» en esta variable global antes de intentar abrir un archivo: así no hay ruta que resolver.
  const g = globalThis as unknown as Global
  if (!g.pdfjsWorker) g.pdfjsWorker = await import('pdfjs-dist/legacy/build/pdf.worker.mjs')

  // Una copia: pdfjs se queda con el arreglo y lo transfiere.
  const data = new Uint8Array(buffer.byteLength)
  data.set(buffer)
  const tarea = pdfjs.getDocument({ data, disableFontFace: true, isEvalSupported: false, useSystemFonts: false, verbosity: 0 })
  const documento = await tarea.promise
  try {
    const paginas: string[] = []
    for (let n = 1; n <= documento.numPages; n++) {
      const pagina = await documento.getPage(n)
      const contenido = await pagina.getTextContent()
      paginas.push(textoDeItems(contenido.items as ItemDeTexto[]).trim())
      pagina.cleanup()
    }
    return { texto: paginas.join('\n\n').trim(), paginas: documento.numPages }
  } finally {
    await documento.destroy()
  }
}
