import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * LS376 · Lo que se imprime: la tarea, la tarea de a una, el diagnóstico, el informe del grupo y el informe de la
 * familia. El papel no lleva la barra, los botones ni los avisos; no corta una pregunta entre páginas; el título y la
 * fecha (o la línea para escribirla) salen arriba de la primera hoja; y no depende del fondo, que el navegador no imprime.
 */
const RAIZ = path.resolve(__dirname, '..')
const leer = (rel: string) => readFileSync(path.join(RAIZ, rel), 'utf8')

const HOJAS = [
  { nombre: 'la tarea (dos versiones)', archivo: 'components/docente/examen-impreso.tsx', pagina: 'app/(focus)/teacher/tareas/[id]/imprimir/page.tsx', sinFondo: true },
  { nombre: 'la tarea de a una', archivo: 'components/docente/tarea-impresa.tsx', pagina: 'app/(focus)/teacher/tareas/[id]/imprimir-una/page.tsx', sinFondo: true },
  { nombre: 'el diagnóstico', archivo: 'components/docente/diagnostico-impreso.tsx', pagina: 'app/(focus)/teacher/diagnosticos/imprimir/[quizId]/page.tsx', sinFondo: false },
  { nombre: 'el informe del grupo', archivo: 'components/docente/grupo/informe-para-imprimir.tsx', pagina: 'app/(focus)/teacher/grupos/[id]/imprimir/page.tsx', sinFondo: true },
] as const

describe('impresión (LS376)', () => {
  it.each(HOJAS)('$nombre: la página está en (focus), sin la barra de la app', ({ pagina }) => {
    expect(existsSync(path.join(RAIZ, pagina))).toBe(true)
    expect(pagina.startsWith('app/(focus)/')).toBe(true)
  })

  it.each(HOJAS)('$nombre: oculta la barra y los botones, saca el margen y tiene título', ({ archivo }) => {
    const codigo = leer(archivo)
    expect(codigo).toContain('print:hidden')
    expect(codigo).toContain('print:max-w-none')
    expect(codigo).toContain('window.print()')
    expect(codigo).toMatch(/<h1\b/)
  })

  it.each(HOJAS)('$nombre: no corta una pregunta o una fila entre páginas', ({ archivo }) => {
    expect(leer(archivo)).toContain('break-inside-avoid')
  })

  it.each(HOJAS.filter((h) => h.sinFondo))('$nombre: no usa colores de fondo (el navegador no los imprime)', ({ archivo }) => {
    const fondos = leer(archivo).match(/(?<![:\w-])bg-[a-z]/g) ?? []
    expect(fondos).toEqual([])
  })

  it('la hoja del alumno lleva el título y las líneas de nombre y fecha en el encabezado', () => {
    for (const archivo of ['components/docente/examen-impreso.tsx', 'components/docente/tarea-impresa.tsx', 'components/docente/diagnostico-impreso.tsx']) {
      const codigo = leer(archivo)
      const encabezado = codigo.slice(codigo.indexOf('<header'), codigo.indexOf('</header>'))
      expect(encabezado, archivo).toContain('<h1')
      expect(encabezado, archivo).toContain('T.fecha')
    }
  })

  it('el informe del grupo lleva el título y la fecha en el encabezado, y sus títulos no quedan solos al pie de una hoja', () => {
    const codigo = leer('components/docente/grupo/informe-para-imprimir.tsx')
    const encabezado = codigo.slice(codigo.indexOf('<header>'), codigo.indexOf('</header>'))
    expect(encabezado).toContain('<h1')
    expect(encabezado).toContain('T.fecha(hoy)')
    for (const h2 of codigo.match(/<h2 className="[^"]*"/g) ?? []) expect(h2).toContain('break-after-avoid')
  })

  it('el informe de la familia oculta su botón y la caja de fondo, y el marco de la entrada oculta su barra y su pie', () => {
    const pagina = leer('app/(entrada)/informe/[token]/page.tsx')
    expect(pagina).toContain('print:border-0 print:bg-white')
    expect(leer('app/(entrada)/informe/[token]/imprimir-informe.tsx')).toContain('print:hidden')
    const marco = leer('components/entrada/marco-de-entrada.tsx')
    expect(marco.match(/print:hidden/g)?.length ?? 0).toBeGreaterThanOrEqual(2)
  })

  it('la hoja sale siempre en modo claro: el layout raíz monta ImpresionEnClaro', () => {
    expect(leer('app/layout.tsx')).toContain('<ImpresionEnClaro />')
  })
})
