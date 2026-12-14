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
    expect(pagina).toContain('print:border-0 print:bg-superficie-tarjeta')
    // LS387: el fondo de la hoja sale de un token, no del blanco de Tailwind.
    expect(pagina).not.toMatch(/print:bg-(white|black|\[)/)
    expect(leer('app/(entrada)/informe/[token]/imprimir-informe.tsx')).toContain('print:hidden')
    const marco = leer('components/entrada/marco-de-entrada.tsx')
    expect(marco.match(/print:hidden/g)?.length ?? 0).toBeGreaterThanOrEqual(2)
  })

  it('LS387: ningun elemento flotante sale en el papel (avisos, ayuda, cookies, barra inferior, dialogos)', () => {
    const clases = (rel: string, ancla: string) => {
      const codigo = leer(rel)
      const i = codigo.indexOf(ancla)
      expect(i, `${rel}: no encuentro «${ancla}»`).toBeGreaterThan(-1)
      return codigo.slice(i, i + 700)
    }
    expect(clases('components/ui/toaster.tsx', '<ToastViewport')).toMatch(/^[^>]*print:hidden/)
    expect(clases('components/caparazon/caparazon.tsx', 'data-barra-inferior')).toMatch(/print:hidden/)
    expect(clases('components/caparazon/caparazon.tsx', '<header ref={barra}')).toMatch(/^[^>]*print:hidden/)
    expect(leer('components/feedback-button.tsx')).toContain('print:hidden')
    expect(leer('components/publico/aviso-de-cookies.tsx')).toContain('print:hidden')
    for (const rel of ['components/ui/dialog.tsx', 'components/ui/alert-dialog.tsx']) {
      const codigo = leer(rel)
      // El fondo oscuro y la caja: los dos.
      expect(codigo.match(/print:hidden/g)?.length ?? 0, rel).toBeGreaterThanOrEqual(2)
    }
    expect(clases('components/docente/diagnostico-impreso.tsx', 'sticky bottom-20')).toMatch(/^[^"]*print:hidden/)
  })

  it('LS387: todo fixed del caparazon y de los componentes globales ya montados lleva print:hidden', () => {
    for (const rel of ['components/caparazon/caparazon.tsx', 'components/ui/toaster.tsx', 'components/feedback-button.tsx', 'components/publico/aviso-de-cookies.tsx']) {
      const codigo = leer(rel)
      for (const linea of codigo.split('\n')) {
        if (/className=/.test(linea) && /\bfixed\b/.test(linea) && !/focus:fixed/.test(linea)) {
          expect(linea, `${rel}: un fixed sin print:hidden saldria en el papel`).toContain('print:hidden')
        }
      }
    }
  })

  it('la hoja sale siempre en modo claro: el layout raíz monta ImpresionEnClaro', () => {
    expect(leer('app/layout.tsx')).toContain('<ImpresionEnClaro />')
  })
})
