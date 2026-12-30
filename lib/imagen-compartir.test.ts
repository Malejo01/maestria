import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { TAMANO_DE_LA_IMAGEN } from '@/lib/imagen-compartir'

const RUTAS = ['app', 'app/(entrada)/profes', 'app/(publica)/precios']

describe('BF1 · imagen para compartir de /, /profes y /precios', () => {
  it('cada ruta tiene su imagen de Open Graph y de Twitter de 1200 × 630', () => {
    expect(TAMANO_DE_LA_IMAGEN).toEqual({ width: 1200, height: 630 })
    for (const dir of RUTAS)
      for (const f of ['opengraph-image.tsx', 'twitter-image.tsx']) {
        const ruta = join(process.cwd(), dir, f)
        expect(existsSync(ruta), ruta).toBe(true)
        const src = readFileSync(ruta, 'utf8')
        expect(src).toMatch(/width: 1200, height: 630/)
        expect(src).toMatch(/image\/png/)
      }
  })

  it('L62 · la marca se lee pegada: partida en dos colores, «IA» recupera el espacio que se pierde entre la «r» y la «I»', () => {
    const src = readFileSync(join(process.cwd(), 'lib/imagen-compartir.tsx'), 'utf8')
    expect(src).toMatch(/<span style=\{\{ color: t\.accion, marginLeft: -4 \}\}>IA<\/span>/)
  })

  it('el layout fija metadataBase y la tarjeta grande de Twitter', () => {
    const layout = readFileSync(join(process.cwd(), 'app/layout.tsx'), 'utf8')
    expect(layout).toMatch(/metadataBase: new URL\(urlDelSitio\(\)\)/)
    expect(layout).toMatch(/summary_large_image/)
  })
})
