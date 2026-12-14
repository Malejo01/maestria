/** LS384 · Guardia de fuente para el zoom al 200 % y el reflujo a 320 px. Ver `tests/lib/zoom-y-reflujo.ts` y docs/calidad/ls384-zoom.md. */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'
import { analizarZoom } from './lib/zoom-y-reflujo'

const RAIZ = join(__dirname, '..')

function archivosDe(ruta: string): string[] {
  const abs = join(RAIZ, ruta)
  if (statSync(abs).isFile()) return [ruta]
  return readdirSync(abs).flatMap((n) => archivosDe(join(ruta, n)))
}

describe('analizador de zoom y reflujo', () => {
  it('ve truncate sin title y deja pasar el que lo tiene', () => {
    expect(analizarZoom('<span className="truncate">{x}</span>')).toEqual([{ linea: 1, tag: 'span', motivo: 'truncate-sin-title' }])
    expect(analizarZoom('<span className="block sm:truncate">{x}</span>')).toHaveLength(1)
    expect(analizarZoom('<span title={x} className="truncate">{x}</span>')).toEqual([])
    expect(analizarZoom('<span className="truncate-algo">{x}</span>')).toEqual([])
  })

  it('ve el botón de altura fija y deja pasar min-h', () => {
    expect(analizarZoom('<Button className="h-14 w-full">x</Button>')).toEqual([{ linea: 1, tag: 'Button', motivo: 'boton-de-altura-fija' }])
    expect(analizarZoom('<Boton className={cn("h-12", y)}>x</Boton>')).toHaveLength(1)
    expect(analizarZoom('<Button className="min-h-14 h-auto">x</Button>')).toEqual([])
    expect(analizarZoom('<input className="h-11 w-full" />')).toEqual([])
    expect(analizarZoom('<Button className="size-11">x</Button>')).toEqual([])
  })
})

describe('el código de la app', () => {
  it('ningún truncate sin title, ningún botón de altura fija', () => {
    const fuera: string[] = []
    for (const archivo of [...archivosDe('app'), ...archivosDe('components')]) {
      const ruta = archivo.replaceAll('\\', '/')
      if (!/\.tsx$/.test(ruta) || ruta.includes('.test.') || ruta.startsWith('components/ui/')) continue
      for (const h of analizarZoom(leerFuente(join(RAIZ, archivo), 'utf8'))) fuera.push(`${ruta}:${h.linea} ${h.motivo} <${h.tag}>`)
    }
    expect(fuera, 'truncate: sumá title={…} (dato) o dejá partir renglón (texto fijo). Botón: min-h-N h-auto').toEqual([])
  })
})
