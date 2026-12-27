import { describe, expect, it } from 'vitest'
import { join } from 'node:path'
import { leerFuente } from './lib/fuente'

/** EQD5.2 · Con la letra al 200 %: los botones parten en renglones y la nota no se corta. Guardia de fuente: jsdom no mide. */
const fuente = (ruta: string) => leerFuente(join(__dirname, '..', ruta))

describe('EQD5.2 · letra al 200 %', () => {
  it('los botones del curso y de la ficha parten en renglones', () => {
    expect(fuente('components/sistema/boton.tsx')).toContain('[&_button]:whitespace-normal')
    expect(fuente('components/docente/grupo/pagina-del-grupo.tsx')).toMatch(/const botonesDeLaCabecera = \(\s*<div className=\{cn\([^>]*BOTONES_QUE_PARTEN/)
    expect(fuente('components/docente/ficha-alumno.tsx')).toMatch(/BOTONES_QUE_PARTEN[^>]*data-acciones-de-la-ficha/)
  })

  it('el recuadro de la nota no pasa del ancho de la tarjeta', () => {
    const resultados = fuente('components/results-screen.tsx')
    expect(resultados).toContain('relative mx-auto w-fit max-w-full')
    expect(resultados).toContain('min-w-[min(9rem,100%)] max-w-full')
  })
})
