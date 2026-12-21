/**
 * CU4 · Los e2e no buscan un marcador de pantalla a nivel de página: lo buscan dentro de `#contenido`.
 *
 * El HTML con streaming de React 19 manda cada límite de Suspense resuelto dentro de un `<div hidden id="S:n">` al final del
 * `body`, fuera de `#contenido`. Mientras no se revela, esa copia oculta y la visible pueden coexistir: `page.locator('[data-comparten]')`
 * cuenta las dos y falla con `strict mode violation` de vez en cuando (cj3, cq3, cs6 en CT; ver docs/calidad/copia-oculta-cu4-2026-12-21.md).
 * El marcador tiene que colgar de `contenido(página)` (`e2e/ayudas.ts`), que acota la búsqueda a `#contenido`.
 *
 * Lista (se suma si la medición de CU4 encuentra otros marcadores dobles): `[data-comparten`, `[data-materia-autodidacta`,
 * `[data-seguimiento-del-curso` y `getByLabel(C.docente.crear.nombre`. `vista` es el locator ya acotado que devuelve
 * `seguimiento()` de bz: buscar dentro de él no cuenta copias de afuera.
 *
 * Los specs de `EXCLUIDOS` (IA real) quedan afuera (C157). Guardia angosta a propósito, como la de CJ6.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EXCLUIDOS } from '../scripts/qa/regresion-sin-ia.mjs'

const E2E = join(__dirname, '..', 'e2e')

function archivos(dir: string, salida: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const ruta = join(dir, e.name)
    if (e.isDirectory()) archivos(ruta, salida)
    else if (e.name.endsWith('.ts')) salida.push(ruta)
  }
  return salida
}

const propios = archivos(E2E)
  .map((ruta) => ({ rel: ruta.slice(E2E.length + 1).split('\\').join('/'), texto: readFileSync(ruta, 'utf8') }))
  .filter((a) => !Object.hasOwn(EXCLUIDOS, a.rel))

const SIN_COMENTARIO = (linea: string) => (/^\s*(\/\/|\*|\/\*)/.test(linea) ? '' : linea)
const MARCADORES = /\.(?:locator|getByLabel)\(\s*(?:[`'"]\[data-(?:comparten|materia-autodidacta|seguimiento-del-curso)|C\.docente\.crear\.nombre)/g
const ACOTADOS = /(?:contenido\([^)]*\)|\bvista)$/

/** Las búsquedas de un marcador de pantalla que no cuelgan de `contenido(…)`, con su línea. */
export function marcadoresSueltos(texto: string): { linea: number; antes: string }[] {
  const salida: { linea: number; antes: string }[] = []
  texto.split('\n').forEach((l, i) => {
    const limpia = SIN_COMENTARIO(l)
    for (const m of limpia.matchAll(MARCADORES)) {
      const antes = limpia.slice(0, m.index).match(/[\w$.()]*$/)?.[0] ?? ''
      if (!ACOTADOS.test(antes)) salida.push({ linea: i + 1, antes })
    }
  })
  return salida
}

describe('CU4 · marcadores de pantalla dentro de #contenido', () => {
  it('hay specs que revisar', () => {
    expect(propios.length).toBeGreaterThan(50)
  })

  it('ningún marcador doble se busca a nivel de página', () => {
    const sueltos = propios.flatMap((a) => marcadoresSueltos(a.texto).map((s) => `${a.rel}:${s.linea} (${s.antes || 'sin receptor'})`))
    expect(sueltos, 'Colgalo de `contenido(página)` (e2e/ayudas.ts): la copia oculta del streaming queda fuera de #contenido').toEqual([])
  })

  it('detecta un marcador suelto y acepta el acotado', () => {
    expect(marcadoresSueltos("await expect(docente.locator('[data-comparten]')).toHaveText('x')")).toHaveLength(1)
    expect(marcadoresSueltos('await p.locator(`[data-materia-autodidacta="${id}"]`).click()')).toHaveLength(1)
    expect(marcadoresSueltos("await docente.getByLabel(C.docente.crear.nombre, { exact: true }).fill('a')")).toHaveLength(1)
    expect(marcadoresSueltos("await expect(contenido(docente).locator('[data-comparten]')).toHaveText('x')")).toEqual([])
    expect(marcadoresSueltos("await contenido(docente).getByLabel(C.docente.crear.nombre, { exact: true }).fill('a')")).toEqual([])
    expect(marcadoresSueltos("await expect(vista.locator('[data-comparten]')).toHaveText('x')")).toEqual([])
    expect(marcadoresSueltos("// docente.locator('[data-comparten]')")).toEqual([])
  })
})
