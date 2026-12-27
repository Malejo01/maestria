import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * EQC14.3 · Lo que jsdom no puede medir (texto al 200 %, 320 px, colores forzados): se fija la clase o la regla que lo
 * resuelve. El resultado se mira en el navegador.
 */
const leer = (ruta: string) => readFileSync(join(__dirname, '..', ruta), 'utf8').replace(/\r\n/g, '\n')

describe('el encabezado parte en renglones en vez de ensanchar la app', () => {
  const caparazon = leer('components/caparazon/caparazon.tsx')
  it('la fila y la caja de botones pueden partir', () => {
    expect(caparazon).toMatch(/flex min-h-\[60px\] w-full max-w-7xl flex-wrap items-center gap-x-3 gap-y-2/)
    expect(caparazon).toMatch(/ml-auto flex flex-wrap items-center justify-end gap-x-1 gap-y-2/)
  })
})

describe('colores forzados', () => {
  const css = leer('app/globals.css')
  const bloque = css.slice(css.indexOf('@media (forced-colors: active)'))
  it('lo elegido lleva borde de 4px y los botones conservan el borde', () => {
    expect(bloque).toMatch(/\[data-slot='button'\] \{\s*border: 1px solid ButtonText;/)
    expect(bloque).toMatch(/\[aria-checked='true'\],\s*\[aria-pressed='true'\] \{\s*border: 4px solid Highlight;/)
    expect(bloque.indexOf("[data-slot='button']")).toBeLessThan(bloque.indexOf("[aria-pressed='true']"))
  })
  it('un hueco bien y uno mal se distinguen sin color', () => {
    expect(bloque).toMatch(/\[data-estado-hueco='bien'\] \{[^}]*border: 4px solid/)
    expect(bloque).toMatch(/\[data-estado-hueco='mal'\] \{[^}]*border: 4px dashed/)
    expect(leer('components/quiz-answer-inputs/gaps-input.tsx').match(/data-estado-hueco=/g)).toHaveLength(2)
  })
  it('la pantalla actual se marca en las dos barras', () => {
    expect(leer('components/caparazon/caparazon.tsx').match(/forced-colors:bg-\[Highlight\]/g)).toHaveLength(2)
  })
})

describe('a 320 px y con el texto al 200 %', () => {
  it('la grilla de Mi progreso no pide 320px de ancho fijo', () => {
    expect(leer('app/(app)/history/historial-cliente.tsx')).toContain('minmax(min(320px,100%),1fr)')
  })
  it('el código de grupo parte en dos renglones antes de quedar angosto', () => {
    const fuente = leer('components/alumno/mis-aulas.tsx')
    expect(fuente).toContain('flex max-w-sm flex-wrap gap-2')
    expect(fuente).toContain('min-w-[min(10rem,100%)] flex-1')
  })
})
