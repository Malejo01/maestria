import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { InformeDelPiloto } from './informe-del-piloto'
import type { ActividadDelInstituto, InformeDelInstituto } from '@/lib/informe-del-instituto-server'
import { INFORME_DEL_PILOTO as T } from '@/lib/textos'

/** L62-5 · La actividad del instituto y la vista de impresión (que entre en el ancho de una A4). */
const dibujar = (actividad?: ActividadDelInstituto) => {
  const informe: InformeDelInstituto = { institucionId: 7, ventana: { desde: '2027-02-08', hasta: '2027-03-12', turno: null, indice: null, origen: 'piloto' }, hay082: false, programas: [], actividad }
  return renderToStaticMarkup(<InformeDelPiloto instituto="Instituto Demo" periodo="Todo el piloto" generado="hoy" turnos={[{ nombre: 'Mesa', href: '/x', activo: false }]} hrefTodo="/x" hrefVolver="/v" turnoElegido={false} informe={informe} />)
}

describe('L62-5 · la sección de actividad', () => {
  it('docentes, cursos abiertos y cerrados y tareas mandadas', () => {
    const html = dibujar({ docentes: 8, tareas: 12, cursos: { abiertos: 6, cerrados: 0 } })
    for (const t of [T.actividad.titulo, T.actividad.docentes, T.actividad.abiertos, T.actividad.cerrados, T.actividad.tareas]) expect(html).toContain(t)
    for (const n of ['>8<', '>12<', '>6<', '>0<']) expect(html).toContain(n)
  })
  it('sin la 076 lo dice en los dos de cursos', () => {
    const html = dibujar({ docentes: '<5', tareas: 0, cursos: 'sin dato (falta la 076)' })
    expect(html.split('sin dato (falta la 076)')).toHaveLength(3)
  })
})

describe('L62-5 · la vista de impresión (A4)', () => {
  const html = dibujar({ docentes: 8, tareas: 12, cursos: { abiertos: 6, cerrados: 1 } })
  it('la actividad no se parte entre hojas', () => {
    expect(html).toMatch(/print:break-inside-avoid[^>]*data-actividad|data-actividad[^>]*print:break-inside-avoid/)
  })
  it('nada con ancho fijo ni que no baje de renglón: entra en el ancho de la hoja', () => {
    // El botón de imprimir (que no baja de renglón) está en el bloque que no sale en el papel.
    const enElPapel = html.replace(/<div class="space-y-3 print:hidden">.*?<\/button>/, '')
    expect(enElPapel).not.toContain('<button')
    expect(enElPapel).not.toMatch(/class="[^"]*\b(?:min-w-\[|w-\[|whitespace-nowrap|overflow-x-auto)/)
    expect(enElPapel).not.toContain('<table')
  })
  it('los turnos y el botón no salen en el papel', () => {
    expect(html).toMatch(/<div class="[^"]*print:hidden[^"]*"><nav/)
  })
})
