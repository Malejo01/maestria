import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { carpetaDeCapturas } from '../e2e/capturas'

/**
 * CO5 · Ningún e2e escribe en `docs/capturas` a mano: pasan por `carpetaDeCapturas`, que va a
 * `test-results/` salvo con `CAPTURAS_VERSIONADAS=1`. Lo decide el código, no la memoria.
 */
const RAIZ = join(__dirname, '..')
const AYUDA = 'capturas.ts'

/** Líneas de código (sin comentarios de línea ni de bloque) que nombran `docs/capturas`. */
function infracciones(texto: string): number[] {
  const malas: number[] = []
  let enBloque = false
  texto.split(/\r?\n/).forEach((l, i) => {
    let resto = l
    let limpio = ''
    while (resto.length) {
      if (enBloque) {
        const fin = resto.indexOf('*/')
        if (fin < 0) { resto = ''; break }
        resto = resto.slice(fin + 2)
        enBloque = false
      } else {
        const ini = resto.indexOf('/*')
        const lin = resto.indexOf('//')
        if (lin >= 0 && (ini < 0 || lin < ini)) { limpio += resto.slice(0, lin); resto = ''; break }
        if (ini < 0) { limpio += resto; resto = ''; break }
        limpio += resto.slice(0, ini)
        resto = resto.slice(ini + 2)
        enBloque = true
      }
    }
    if (/docs[\\/]capturas/.test(limpio)) malas.push(i + 1)
  })
  return malas
}

describe('CO5 · capturas fuera de docs/', () => {
  it('ningún archivo de e2e/ nombra docs/capturas en el código, salvo la ayuda', () => {
    const mal: string[] = []
    for (const nombre of readdirSync(join(RAIZ, 'e2e'))) {
      if (!/\.ts$/.test(nombre) || nombre === AYUDA) continue
      const n = infracciones(readFileSync(join(RAIZ, 'e2e', nombre), 'utf8'))
      if (n.length) mal.push(`e2e/${nombre}:${n.join(',')}`)
    }
    expect(mal).toEqual([])
  })

  it('mutación sembrada: un docs/capturas/x en el código se detecta, en un comentario no', () => {
    expect(infracciones("const D = 'docs/capturas/x'")).toEqual([1])
    expect(infracciones('page.screenshot({ path: `docs/capturas/x/${n}.png` })')).toEqual([1])
    expect(infracciones("// Capturas en docs/capturas/x\n/* docs/capturas/y\n docs/capturas/z */\nconst a = 1")).toEqual([])
  })

  it('la ayuda da test-results/ por defecto y docs/ solo con CAPTURAS_VERSIONADAS=1', () => {
    expect(carpetaDeCapturas('bv7', {})).toBe('test-results/capturas/bv7')
    expect(carpetaDeCapturas('bv7', { CAPTURAS_VERSIONADAS: '0' })).toBe('test-results/capturas/bv7')
    expect(carpetaDeCapturas('bv7', { CAPTURAS_VERSIONADAS: '1' })).toBe('docs/capturas/bv7')
    expect(carpetaDeCapturas('bp/agus/a.png', { CAPTURAS_VERSIONADAS: '1' })).toBe('docs/capturas/bp/agus/a.png')
  })

  it('lee y escribe en la misma carpeta (misma entrada, misma salida)', () => {
    expect(carpetaDeCapturas('bv7', {})).toBe(carpetaDeCapturas('bv7', {}))
  })
})
