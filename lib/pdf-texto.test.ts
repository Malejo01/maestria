import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { asegurarClasesDeDibujo, extraerTextoDePdf, textoDeItems } from './pdf-texto'
import { extraerTextoDePrograma } from './lectura-programa-server'
import { comoLeerPrograma, quitarMarcasDePagina } from './lectura-programa'

const PDF = 'application/pdf'
const leer = (n: string) => readFileSync(`qa-fixtures/programas-terciario/${n}.pdf`)

/** Un PDF de una página sin texto, como un escaneo: sólo un rectángulo. */
function pdfSinTexto(): Buffer {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Contents 4 0 R >>',
  ]
  const flujo = '10 10 50 50 re f'
  let pdf = '%PDF-1.4\n'
  const offsets: number[] = []
  objs.forEach((o, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n` })
  offsets.push(pdf.length)
  pdf += `4 0 obj\n<< /Length ${flujo.length} >>\nstream\n${flujo}\nendstream\nendobj\n`
  const xref = pdf.length
  pdf += `xref\n0 5\n0000000000 65535 f \n${offsets.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(pdf, 'latin1')
}

describe('extraerTextoDePdf (BS6)', () => {
  it('lee el texto de un programa ficticio, con las unidades y los renglones', async () => {
    const { texto, paginas } = await extraerTextoDePdf(leer('alfabetizacion-inicial'))
    expect(paginas).toBeGreaterThanOrEqual(1)
    expect(texto).toContain('Alfabetización Inicial')
    expect(texto).toMatch(/Unidad 1/)
    expect(texto.split('\n').length).toBeGreaterThan(10)
  })

  it('lo toma extraerTextoDePrograma y alcanza para leerlo como texto, sin modelo', async () => {
    const leido = await extraerTextoDePrograma(leer('didactica-de-la-matematica'), PDF)
    expect(comoLeerPrograma({ mimeType: PDF, texto: quitarMarcasDePagina(leido.texto), paginas: leido.paginas })).toBe('texto')
  })

  it('un PDF sin texto (escaneo) da texto vacío y se lee con el archivo entero', async () => {
    const leido = await extraerTextoDePrograma(pdfSinTexto(), PDF)
    expect(leido.texto).toBe('')
    expect(leido.paginas).toBe(1)
    expect(comoLeerPrograma({ mimeType: PDF, texto: leido.texto, paginas: leido.paginas })).toBe('archivo')
  })

  it('un PDF roto lanza (quien llama lo manda al modelo)', async () => {
    await expect(extraerTextoDePdf(Buffer.from('%PDF-1.4 esto no es un pdf'))).rejects.toThrow()
  })

  it('no pisa las clases de dibujo que ya existen y completa las que faltan', () => {
    const real = class {}
    const g: Record<string, unknown> = { DOMMatrix: real }
    asegurarClasesDeDibujo(g)
    expect(g.DOMMatrix).toBe(real)
    expect(typeof g.Path2D).toBe('function')
    expect(typeof g.ImageData).toBe('function')
  })

  it('textoDeItems usa el fin de línea de pdfjs', () => {
    expect(textoDeItems([{ str: 'a' }, { str: 'b', hasEOL: true }, { str: 'c' }])).toBe('ab\nc')
  })
})
