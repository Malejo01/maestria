import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/** COM3 · Ningún monto ni porcentaje escrito en el código de los pagos: salen de las variables. */
describe('COM3 · lib/pagos*.ts sin montos ni porcentajes escritos', () => {
  const archivos = readdirSync(__dirname).filter((f) => /^pagos.*\.ts$/.test(f) && !/\.test\.ts$/.test(f))

  it('hay archivos que mirar', () => {
    expect(archivos).toContain('pagos.ts')
  })

  for (const archivo of archivos) {
    it(`${archivo}: sin números de 4 o más cifras ni un 40 como porcentaje`, () => {
      const fuente = readFileSync(join(__dirname, archivo), 'utf-8')
        .split('\n')
        .map((l) => l.replace(/\/\/.*/, ''))
        .join('\n')
        .replace(/\/\*[\s\S]*?\*\//g, '')
      // Los ids de Mercado Pago y las fechas son texto de comentario o claves: lo que cuenta es el código.
      const largos = fuente.match(/(?<![\w.'-])\d{4,}(?![\w'-])/g) ?? []
      expect(largos).toEqual([])
      expect(fuente).not.toMatch(/(?<![\w.])40\s*%|porcentaje\s*[:=]\s*40\b|(?<![\w.])40(?![\w.])/)
    })
  }
})
