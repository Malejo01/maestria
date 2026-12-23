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
})
