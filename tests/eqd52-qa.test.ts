/** EQD5.2 (QA) · jsdom no mide: se fija que cada lugar que QA midió a 390 px o al 200 % tenga la clase que lo arregla. */
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

describe('EQD5.2 (QA)', () => {
  it.each([
    ['la tarjeta del curso parte la materia', 'components/docente/tarjeta-de-grupo.tsx', /relative min-w-0 cursor-pointer [^"]*\[overflow-wrap:anywhere\]/],
    ['la cabecera de la ficha parte la materia', 'components/docente/ficha-alumno.tsx', /'flex min-w-0 flex-col gap-4 \[overflow-wrap:anywhere\] sm:flex-row sm:items-start'/],
    ['la respuesta en Correcciones parte', 'components/docente/correcciones.tsx', /bg-superficie-tarjeta \[overflow-wrap:anywhere\]" data-ensayo=/],
    ['el fieldset de un criterio puede angostarse', 'components/docente/correcciones.tsx', /<fieldset className="min-w-0 space-y-2">/],
    ['la vista previa cerrada mide un renglón', 'components/docente/correcciones.tsx', /nota line-clamp-1 max-h-\[1lh\] text-texto-suave \[overflow-wrap:anywhere\]/],
    ['quitar de la ficha parte', 'components/docente/ficha-alumno.tsx', /BOTONES_QUE_PARTEN\)\} data-quitar-del-grupo/],
    ['guardar qué prepara parte', 'components/docente/editor-preparacion.tsx', /cn\('flex flex-wrap items-center gap-3', BOTONES_QUE_PARTEN\)/],
    ['armar diagnóstico parte', 'components/docente/seccion-diagnostico.tsx', /cn\('flex max-w-full flex-col gap-1 sm:shrink-0 sm:items-end', BOTONES_QUE_PARTEN\)/],
    ['elegir varios temas parte', 'components/alumno/mis-aulas.tsx', /<div className=\{BOTONES_QUE_PARTEN\}>\s*<Boton\s+variante="secundario"\s+aria-expanded=\{abierto\}/],
  ])('%s', (_n, ruta, patron) => {
    expect(leerFuente(ruta)).toMatch(patron)
  })

  it('el aviso de la fórmula ancha toma el color del recuadro (texto-suave no llega a 4,5 sobre la superficie suave)', () => {
    expect(leerFuente('components/latex-renderer.tsx')).toContain('<span aria-hidden="true" className="nota block font-normal print:hidden">')
  })
})
