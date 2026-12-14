/**
 * LS389 · Texto de color sobre un fondo translúcido de la misma cadena de clases (`bg-flojo/10 text-flojo`). El fondo se mezcla con la
 * página y con la tarjeta (el peor de los dos) en el tema claro y en el oscuro; el texto tiene que llegar a 4,5:1, o a 3:1 si es grande
 * (≥ 24 px, o ≥ 18,66 px en negrita). Para arreglarlo se cambia el token del texto (`text-texto`) o se sube la opacidad del fondo:
 * nunca el valor de un token. Complementa `tests/contraste-de-estados.test.ts` (texto de un hijo sobre el fondo de su contenedor).
 */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { analizarCombinaciones, evaluar } from './lib/combinaciones-de-contraste'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')

function archivosDe(ruta: string): string[] {
  const abs = join(RAIZ, ruta)
  if (statSync(abs).isFile()) return [ruta]
  return readdirSync(abs).flatMap((n) => archivosDe(join(ruta, n)))
}

describe('analizador de combinaciones texto / fondo translúcido', () => {
  it('encuentra el par en una cadena, en un mapa y en la unión de un className', () => {
    expect(analizarCombinaciones('<p className="bg-flojo/10 text-flojo">x</p>')).toEqual([{ linea: 1, texto: 'flojo', fondo: 'flojo/10', grande: false }])
    expect(analizarCombinaciones("const C = { a: 'border bg-logrado/10 text-texto-suave' }")).toHaveLength(1)
    expect(analizarCombinaciones('<p className={cn("bg-accion/10", activo && "text-accion")}>x</p>')).toEqual([{ linea: 1, texto: 'accion', fondo: 'accion/10', grande: false }])
  })

  it('ignora variantes, fondos opacos y textos sin token', () => {
    expect(analizarCombinaciones('<p className="hover:bg-flojo/10 text-flojo">x</p>')).toEqual([])
    expect(analizarCombinaciones('<p className="bg-flojo-fondo text-flojo">x</p>')).toEqual([])
    expect(analizarCombinaciones('<p className="bg-flojo/10 text-sm">x</p>')).toEqual([])
    expect(analizarCombinaciones('<p className="bg-flojo/10 sm:text-flojo">x</p>')).toEqual([])
  })

  it('reconoce el texto grande', () => {
    expect(analizarCombinaciones('<h2 className="bg-flojo/10 text-flojo titulo-m">x</h2>')[0].grande).toBe(true)
    expect(analizarCombinaciones('<h2 className="bg-flojo/10 text-flojo text-2xl">x</h2>')[0].grande).toBe(true)
    expect(analizarCombinaciones('<h2 className="bg-flojo/10 text-flojo text-xl font-bold">x</h2>')[0].grande).toBe(true)
    expect(analizarCombinaciones('<h2 className="bg-flojo/10 text-flojo text-lg font-bold">x</h2>')[0].grande).toBe(false)
  })

  it('mide: flojo sobre flojo/10 queda debajo de 4,5 (4,20 sobre la página, en claro); texto sobre flojo/10 pasa de sobra', () => {
    const malo = evaluar({ texto: 'flojo', fondo: 'flojo/10', grande: false })
    expect(malo.tema).toBe('claro')
    expect(malo.peor).toBeGreaterThan(4.1)
    expect(malo.peor).toBeLessThan(4.5)
    expect(evaluar({ texto: 'flojo', fondo: 'flojo/10', grande: true }).peor).toBeGreaterThan(evaluar({ texto: 'flojo', fondo: 'flojo/10', grande: true }).minimo)
    expect(evaluar({ texto: 'texto', fondo: 'flojo/30', grande: false }).peor).toBeGreaterThan(8)
  })
})

describe('el código de la app', () => {
  it('ninguna combinación de texto de color con fondo translúcido baja de AA', () => {
    const fuera: string[] = []
    for (const archivo of [...archivosDe('app'), ...archivosDe('components')]) {
      const ruta = archivo.replaceAll('\\', '/')
      if (!/\.tsx$/.test(ruta) || ruta.includes('.test.') || ruta.startsWith('components/ui/')) continue
      for (const c of analizarCombinaciones(leerFuente(join(RAIZ, archivo), 'utf8'))) {
        const e = evaluar(c)
        if (e.peor < e.minimo) fuera.push(`${ruta}:${c.linea} text-${c.texto} sobre bg-${c.fondo} = ${e.peor.toFixed(2)} (${e.tema}, mínimo ${e.minimo})`)
      }
    }
    expect(fuera, 'Usá text-texto o subí la opacidad del fondo; no cambies el valor de un token').toEqual([])
  })
})
