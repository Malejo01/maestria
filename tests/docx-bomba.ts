import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * LS286b · Un .docx real de los fixtures al que se le cambia, en el directorio central, el tamaño descomprimido declarado por
 * uno de gigas (una «zip bomb» de mentira: el archivo sigue pesando lo mismo y empieza con `PK\x03\x04`).
 */
export function docxConBomba(): Buffer {
  const bytes = Buffer.from(readFileSync(join(process.cwd(), 'qa-fixtures', 'programas-terciario', 'didactica-de-la-matematica.docx')))
  const central = bytes.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]))
  if (central < 0) throw new Error('El fixture no trae directorio central')
  bytes.writeUInt32LE(900 * 1024 * 1024, central + 24)
  return bytes
}
