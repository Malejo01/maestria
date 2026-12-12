import { describe, expect, it } from 'vitest'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { leerFuente } from './lib/fuente'

/**
 * LS386 · Toda ruta que lee un archivo con `req.formData()` o `req.arrayBuffer()` mira antes el `Content-Length`
 * (`pedidoDeclaraMasDe`, lib/peso-del-pedido.ts): `formData()` junta el pedido entero en memoria antes de poder mirar `file.size`.
 */
const RAIZ = join(__dirname, '..', 'app')
const rutas = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? rutas(join(dir, e.name)) : e.name === 'route.ts' ? [join(dir, e.name)] : []))

/** Rutas que leen el cuerpo entero a propósito. Esta lista solo se achica. */
const EXCEPCIONES: Record<string, string> = {}

describe('LS386 · las subidas cortan por Content-Length antes de leer', () => {
  const conLectura = rutas(RAIZ).filter((f) => /\b(?:req|request)\.(?:formData|arrayBuffer|blob)\(\)/.test(leerFuente(f).replace(/\/\/.*$/gm, '')))

  it('hay rutas con subida (la prueba no pasa en vacío)', () => {
    expect(conLectura.length).toBeGreaterThanOrEqual(4)
  })

  it.each(conLectura.map((f) => [f.split(/[\\/]app[\\/]/)[1].replace(/\\/g, '/'), f] as const))('%s', (nombre, archivo) => {
    if (EXCEPCIONES[nombre]) return
    const fuente = leerFuente(archivo)
    const lectura = fuente.search(/\b(?:req|request)\.(?:formData|arrayBuffer|blob)\(\)/)
    const tope = fuente.indexOf('pedidoDeclaraMasDe(')
    expect(tope, 'no llama a pedidoDeclaraMasDe').toBeGreaterThan(-1)
    expect(tope, 'el tope tiene que ir antes de leer el pedido').toBeLessThan(lectura)
  })
})
