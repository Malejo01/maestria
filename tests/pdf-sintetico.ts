/**
 * EQC14.5 · PDF mínimos, hechos a mano, para probar los topes de lectura. No es un test.
 */
import { deflateSync } from 'node:zlib'

export interface OpcionesDePdf {
  paginas?: number
  /** El flujo de contenido, el mismo para todas las páginas. */
  contenido?: string
  /** Guarda el flujo comprimido, como los PDF de verdad. */
  comprimido?: boolean
  /** Lo que se suma al diccionario del flujo (p. ej. `/Subtype /Image`). */
  diccionario?: string
}

const RENGLONES = 'BT /F1 10 Tf 14 TL 40 760 Td (Unidad 1: Fracciones y decimales) Tj T* ET'

export function pdfDePrueba({ paginas = 1, contenido = RENGLONES, comprimido = false, diccionario = '' }: OpcionesDePdf = {}): Buffer {
  const flujo = comprimido ? deflateSync(Buffer.from(contenido, 'latin1')) : Buffer.from(contenido, 'latin1')
  const filtro = comprimido ? '/Filter /FlateDecode ' : ''
  // 1 catálogo · 2 árbol de páginas · 3 fuente · 4 flujo · 5 en adelante, las páginas.
  const hijos = Array.from({ length: paginas }, (_, i) => `${i + 5} 0 R`).join(' ')
  const objetos = [
    Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'),
    Buffer.from(`<< /Type /Pages /Kids [${hijos}] /Count ${paginas} >>`),
    Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'),
    Buffer.concat([Buffer.from(`<< /Length ${flujo.length} ${filtro}${diccionario}>>\nstream\n`), flujo, Buffer.from('\nendstream')]),
    ...Array.from({ length: paginas }, () => Buffer.from('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 3 0 R >> >> >>')),
  ]
  const partes = [Buffer.from('%PDF-1.5\n')]
  let posicion = partes[0].length
  const posiciones: number[] = []
  objetos.forEach((objeto, i) => {
    posiciones.push(posicion)
    const parte = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), objeto, Buffer.from('\nendobj\n')])
    partes.push(parte)
    posicion += parte.length
  })
  const tabla = posiciones.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')
  partes.push(Buffer.from(`xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${tabla}trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${posicion}\n%%EOF\n`))
  return Buffer.concat(partes)
}
