import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/** EQB24.2 · H9: las pestañas de Tareas no saltan de ancho entre Armar y Banco a 1280. */
const leer = (ruta: string) => readFileSync(join(process.cwd(), ruta), 'utf8')
const ANCHO = 'mx-auto w-full max-w-4xl'

describe('el ancho de Armar y Banco', () => {
  it('el Banco va en la columna centrada', () => {
    expect(leer('app/(app)/teacher/banco/page.tsx')).toContain(ANCHO)
  })
  it('Armar (la sección Tareas del panel, y su esqueleto) usa la misma', () => {
    const panel = leer('components/docente/panel-del-docente.tsx')
    expect(panel).toContain(`seccionDeLaBarra === 'tareas' && '${ANCHO}'`)
    expect(panel.match(/anchoDeLaSeccion/g)?.length).toBeGreaterThanOrEqual(3)
  })

  /** EQB26.1 · N5: las cinco pestañas caen a la misma altura (24 px de aire arriba). */
  it('las páginas de Banco, Corregir e Importar dejan el mismo espacio arriba', () => {
    for (const pagina of ['banco', 'correcciones', 'importar']) {
      expect(leer(`app/(app)/teacher/${pagina}/page.tsx`), pagina).toMatch(new RegExp(`${ANCHO} space-y-\\d py-6"`))
    }
  })
  it('en el panel el contador del plan vive dentro de ese espacio, esté o no, y el esqueleto lo respeta', () => {
    const panel = leer('components/docente/panel-del-docente.tsx')
    expect(panel).toMatch(/className="mb-0 min-h-6">\s*<ContadorDelPlan/)
    expect(panel).toContain("cn(anchoDeLaSeccion, seccionDeLaBarra === 'tareas' && 'pt-6')")
  })
})
