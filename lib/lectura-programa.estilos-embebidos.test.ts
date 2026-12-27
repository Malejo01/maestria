import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import mammoth from 'mammoth'
import { describe, expect, it } from 'vitest'
import { MIME_DOCX } from '@/lib/lectura-programa'
import { extraerTextoDePrograma } from '@/lib/lectura-programa-server'

/**
 * EQC10.1 · Un .docx puede traer adentro reglas de estilo para mammoth (`mammoth/style-map`). No las usamos y vienen de quien sube
 * el archivo: con una armada a propósito, el lector se cuelga (GHSA-fp33-4hh4-xjj5). No se leen.
 */
describe('el Word con reglas de estilo adentro', () => {
  const original = readFileSync(join(process.cwd(), 'qa-fixtures', 'programas-terciario', 'didactica-de-la-matematica.docx'))
  const conReglas = async (reglas: string) => Buffer.from((await mammoth.embedStyleMap({ buffer: original }, reglas)).toBuffer())

  it('se ignoran: una regla que esconde todos los párrafos no cambia el texto', async () => {
    const esperado = (await extraerTextoDePrograma(original, MIME_DOCX)).texto
    expect(esperado.length).toBeGreaterThan(200)
    expect((await extraerTextoDePrograma(await conReglas('p => !'), MIME_DOCX)).texto).toBe(esperado)
  })

  it('una comilla sin cerrar con muchas barras no cuelga la lectura', async () => {
    const docx = await conReglas(`p[style-name='${'\\\\'.repeat(24)}`)
    const desde = performance.now()
    await extraerTextoDePrograma(docx, MIME_DOCX)
    expect(performance.now() - desde).toBeLessThan(3_000)
  })
})
