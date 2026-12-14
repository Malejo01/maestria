// Verifica sin IA: extrae el texto con lo mismo que usa la app y comprueba que estén todas las unidades, temas y bibliografía.
//   npx tsx qa-fixtures/programas-terciario/verificar-extraccion.mts
import { readFileSync } from 'node:fs'
import { extraerTextoDePrograma, MIME_DOCX } from '../../lib/lectura-programa-server'
import { PROGRAMAS } from './programas.mjs'
const MIME_PDF = 'application/pdf'
for (const p of PROGRAMAS) for (const f of p.formatos) {
  const { texto, paginas } = await extraerTextoDePrograma(readFileSync(`qa-fixtures/programas-terciario/${p.archivo}.${f}`), f === 'pdf' ? MIME_PDF : MIME_DOCX)
  const norm = (s: string) => s.replace(/\s+/g, ' ').replace(/^- /, '')
  const t = norm(texto)
  const faltan: string[] = []
  p.unidades.forEach((u: { titulo: string; temas: string[]; bibliografia: string[] }, i: number) => { for (const x of [`Unidad ${i + 1}: ${u.titulo}`, ...u.temas, ...u.bibliografia]) if (!t.includes(norm(x))) faltan.push(x) })
  console.log(p.archivo, f, 'chars', texto.length, 'pags', paginas, 'faltan', faltan.length, faltan.slice(0,3))
}
