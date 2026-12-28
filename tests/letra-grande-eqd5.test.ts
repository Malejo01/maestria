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

describe('EQD5.2 · nombres largos sin espacios', () => {
  it.each([
    ['tarjeta de grupo (materia y nombre)', 'components/docente/tarjeta-de-grupo.tsx', /<h2 className="titulo-m min-w-0 text-texto \[overflow-wrap:anywhere\]">/g, 2],
    ['nombre en la ficha', 'components/docente/ficha-alumno.tsx', /<h1 className="titulo-l min-w-0 text-texto \[overflow-wrap:anywhere\]">/g, 1],
    ['migas', 'components/sistema/migas.tsx', /\[overflow-wrap:anywhere\]/g, 2],
    ['Correcciones: encabezado, alumno y tarjeta', 'components/docente/correcciones.tsx', /\[overflow-wrap:anywhere\]/g, 3],
    ['Tareas: tarjeta', 'components/docente/mis-tareas.tsx', /<li data-tarea-id=\{quiz\.id\} className=\{cn\('flex min-w-0 flex-col gap-3 break-words rounded-lg border border-borde p-4 \[overflow-wrap:anywhere\]', CLASES_DE_DESTACADA\)\}>/g, 1],
  ])('%s', (_n, ruta, patron, veces) => {
    expect(fuente(ruta).match(patron)).toHaveLength(veces)
  })

  it('los filtros de materia de Tareas parten en renglones', () => {
    expect(fuente('components/docente/mis-tareas.tsx')).toMatch(/className=\{cn\('flex flex-wrap gap-2', BOTONES_QUE_PARTEN\)\}/)
  })
})

describe('EQD5.2 · nombres largos en las pantallas del alumno', () => {
  it('«Practicar sin nota»: la unidad y el botón del tema parten', () => {
    const s = fuente('components/alumno/temas-por-unidad.tsx')
    expect(s).toContain('<span className="min-w-0 [overflow-wrap:anywhere]">')
    expect(s).toContain("<li key={tema.id} className={cn('min-w-0 [overflow-wrap:anywhere]', BOTONES_QUE_PARTEN)}>")
  })
  it('«Por tema»: toda la tarjeta parte, también el botón', () => {
    expect(fuente('components/alumno/progreso/progreso-por-tema.tsx')).toContain("<li key={clave} className={cn('flex min-w-0 flex-col gap-2 rounded-lg border border-borde bg-superficie-tarjeta p-3 [overflow-wrap:anywhere]', BOTONES_QUE_PARTEN)}>")
  })
})
