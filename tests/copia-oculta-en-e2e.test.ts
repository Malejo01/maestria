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
import { archivosDelHumo, EXCLUIDOS } from '../scripts/qa/regresion-sin-ia.mjs'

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

/**
 * CV4 · Ampliación (C160, C171). Cualquier `<página>.locator('[data-…')` a nivel de página puede contar la copia oculta.
 * «Página» = una variable asignada desde `await <x>.newPage()`, el `page` de un test (`async ({ page`) o un parámetro `: Page`.
 * No cuentan un `Locator` (`fila`, `dialogo`, `vista`) ni lo que cuelga de `contenido(…)`.
 */
const FUERA = /\/\/\s*fuera de #contenido:/

export function receptoresDePagina(texto: string): Set<string> {
  const nombres = new Set<string>()
  for (const m of texto.matchAll(/\b([A-Za-z_$][\w$]*)\s*=\s*await\s+[\w$.()]+\.newPage\(\)/g)) nombres.add(m[1])
  for (const m of texto.matchAll(/async\s*\(\s*\{([^}]*)\}/g)) {
    for (const campo of m[1].split(',')) {
      const [nombre, alias] = campo.split(':').map((x) => x.trim())
      if (nombre === 'page') nombres.add(alias || nombre)
    }
  }
  for (const m of texto.matchAll(/\b([A-Za-z_$][\w$]*)\s*:\s*Page\b/g)) nombres.add(m[1])
  return nombres
}

/** Las líneas con `<página>.locator('[data-…` sin anotar. */
export function locatorsDePagina(texto: string): number[] {
  const paginas = receptoresDePagina(texto)
  if (paginas.size === 0) return []
  const patron = new RegExp(`(?<![\\w$.)])(?:${[...paginas].join('|')})\\.locator\\(\\s*[\`'"]\\[data-`, 'g')
  const salida: number[] = []
  texto.split('\n').forEach((l, i) => {
    if (FUERA.test(l)) return
    const limpia = SIN_COMENTARIO(l)
    for (const _ of limpia.matchAll(patron)) salida.push(i + 1)
  })
  return salida
}

const delHumo = new Set<string>(archivosDelHumo())

describe('CV4 · el humo, sin localizadores de marcador a nivel de página', () => {
  const delHumoPropios = propios.filter((a) => delHumo.has(a.rel))

  it('encuentra los 20 specs del humo', () => {
    expect(delHumoPropios).toHaveLength(delHumo.size)
  })

  it("ningún `<página>.locator('[data-…')` sin `contenido(` ni `// fuera de #contenido:`", () => {
    const sueltos = delHumoPropios.flatMap((a) => locatorsDePagina(a.texto).map((n) => `${a.rel}:${n}`))
    expect(sueltos, 'Colgalo de `contenido(página)` (e2e/ayudas.ts) o anotá `// fuera de #contenido: <dónde vive>`').toEqual([])
  })
})

/**
 * Trinquete: el resto de e2e/ (fuera del humo y de EXCLUIDOS). Solo baja: si un spec pasa localizadores a `contenido(…)`,
 * bajá su número acá. Un archivo que no está en el mapa tiene que estar en 0.
 */
export const TRINQUETE: Record<string, number> = {
  'ac8-modalidad.spec.ts': 4,
  'ad4-salto.spec.ts': 3,
  'af7-recorrido.spec.ts': 2,
  'ak4-recorrido.spec.ts': 2,
  'al4-humo.spec.ts': 1,
  'an2-demo.spec.ts': 5,
  'an3-inicio.spec.ts': 1,
  'autodidacta-pase.spec.ts': 2,
  'aw4-hitos.spec.ts': 2,
  'ay4-seguimiento.spec.ts': 3,
  'ayuda.spec.ts': 3,
  'az-ayudas.ts': 1,
  'bb-traer.spec.ts': 20,
  'bi6-agus.spec.ts': 18,
  'bm3-accesibilidad-docente.spec.ts': 2,
  'bn1-sofi.spec.ts': 3,
  'bo4-tipos.spec.ts': 20,
  'br1-admin-programas.spec.ts': 3,
  'br15-oscuro.spec.ts': 4,
  'br2-entrar-por-el-link.spec.ts': 1,
  'br3-br4.spec.ts': 4,
  'br7-recorrido.spec.ts': 3,
  'bu1-pixel.spec.ts': 1,
  'cd1-sin-profe.spec.ts': 1,
  'ce2-del-flojo-a-la-tarea.spec.ts': 4,
  'ce5-seguimiento.spec.ts': 7,
  'cg5-como-te-ve.spec.ts': 3,
  'ci2-hoy-hecha.spec.ts': 3,
  'ci3-sugerencia.spec.ts': 24,
  'cj2-semana-del-examen.spec.ts': 6,
  'cj3-por-unidad.spec.ts': 2,
  'ck1-orden.spec.ts': 1,
  'ck3-reforzar.spec.ts': 2,
  'cm1-tp-retomado.spec.ts': 2,
  'cm2-orden-del-curso.spec.ts': 3,
  'cm3-armar-repaso.spec.ts': 2,
  'cm4-avisos-al-armar.spec.ts': 7,
  'cn1-sin-programa.spec.ts': 1,
  'cn2-buscar-en-el-curso.spec.ts': 3,
  'co3-repaso-del-alumno.spec.ts': 5,
  'co4-filtro-con-aviso.spec.ts': 1,
  'cp1-seguir-desde-la-lista.spec.ts': 3,
  'cp2-buscar-en-la-coordinacion.spec.ts': 4,
  'cq3-tp-siete-dias.spec.ts': 3,
  'cq6-repaso-desde-una.spec.ts': 2,
  'cs6-datos-largos.spec.ts': 1,
  'examen-impreso.spec.ts': 3,
  'grafico.spec.ts': 1,
  'importar-moodle.spec.ts': 4,
  'informe-familia.spec.ts': 1,
  'ls25-alumno.spec.ts': 5,
  'ls39-invitado.spec.ts': 1,
  'materia-de-ejemplo.spec.ts': 1,
  'novedades.spec.ts': 1,
  'portada.spec.ts': 2,
  'primera-profe.spec.ts': 4,
  'pwa.spec.ts': 1,
  'referidos.spec.ts': 2,
  'repasar-hoy.spec.ts': 4,
  'reportar-sin-tapar.spec.ts': 4,
  'respaldo.spec.ts': 1,
  'salud.spec.ts': 2,
  'tipos-moodle.spec.ts': 2,

}

describe('CV4 · trinquete de localizadores a nivel de página en el resto de e2e/', () => {
  const resto = propios.filter((a) => !delHumo.has(a.rel))
  const mensaje = 'colgalo de `contenido(página)` (e2e/ayudas.ts); la copia oculta del streaming queda fuera de #contenido (CU4)'

  it('ningún archivo sube ni aparece uno nuevo con localizadores', () => {
    const subieron = resto
      .map((a) => ({ rel: a.rel, n: locatorsDePagina(a.texto).length, tope: TRINQUETE[a.rel] ?? 0 }))
      .filter((a) => a.n > a.tope)
      .map((a) => `${a.rel}: ${a.n} > ${a.tope}`)
    expect(subieron, mensaje).toEqual([])
  })

  it('si un archivo baja, se baja su número en el mapa (la lista solo se achica)', () => {
    const bajaron = Object.entries(TRINQUETE)
      .map(([rel, tope]) => ({ rel, tope, n: locatorsDePagina(resto.find((a) => a.rel === rel)?.texto ?? '').length }))
      .filter((a) => a.n < a.tope)
      .map((a) => `${a.rel}: hoy ${a.n}, el mapa dice ${a.tope}`)
    expect(bajaron, 'Bajá el número en TRINQUETE').toEqual([])
  })

  it('el mapa no nombra archivos del humo ni que no existen', () => {
    const rels = new Set(resto.map((a) => a.rel))
    expect(Object.keys(TRINQUETE).filter((r) => !rels.has(r))).toEqual([])
  })

  it("autotest de mutación: `page.locator('[data-x]')` cuenta; lo acotado o anotado, no", () => {
    const base = "test('x', async ({ page }) => {\n"
    expect(locatorsDePagina(base + "  await page.locator('[data-x]').click()\n})")).toEqual([2])
    expect(locatorsDePagina('const p = await ctx.newPage()\n  await p.locator(`[data-x="${1}"]`).click()')).toEqual([2])
    expect(locatorsDePagina("async function f(q: Page) {\n await q.locator('[data-x]').click()\n}")).toEqual([2])
    expect(locatorsDePagina(base + "  await contenido(page).locator('[data-x]').click()\n})")).toEqual([])
    expect(locatorsDePagina(base + "  const fila = page.getByRole('row')\n  await fila.locator('[data-x]').click()\n})")).toEqual([])
    expect(locatorsDePagina(base + "  await page.locator('[data-x]').click() // fuera de #contenido: el globo\n})")).toEqual([])
    expect(locatorsDePagina(base + "  // page.locator('[data-x]')\n})")).toEqual([])
  })

  it('mutación: un archivo con uno más que su tope se detecta', () => {
    const texto = "test('x', async ({ page }) => {\n await page.locator('[data-a]').click()\n await page.locator('[data-b]').click()\n})"
    const tope = 1
    expect(locatorsDePagina(texto).length > tope).toBe(true)
  })
})
