/**
 * LS364 · Guardia de fuente: toda `page.tsx` de la app tiene un título de pestaña que la distingue. Sin título, el navegador
 * muestra el de la portada («MaestrIA: tu alumno llega a la mesa…») en todas las pestañas.
 *
 * Una página tiene título si ella misma exporta `metadata` o `generateMetadata`, o si hereda el de un `layout.tsx` que es solo
 * suyo (ningún otro `page.tsx` cuelga de ese layout: si dos páginas comparten el layout, comparten el título y no se distinguen).
 * Las que solo redirigen no cuentan. El layout raíz (`app/layout.tsx`) no cuenta: es el título por defecto.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = join(__dirname, '..')
const APP = join(RAIZ, 'app')

/** Páginas que se quedan con el título por defecto del layout raíz, con el motivo. */
const CON_EL_TITULO_POR_DEFECTO: Record<string, string> = {
  'app/(entrada)/page.tsx': 'La portada es el título por defecto de MaestrIA (layout raíz); con sesión redirige.',
}

function archivos(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const ruta = join(dir, n)
    if (statSync(ruta).isDirectory()) archivos(ruta, salida)
    else if (/^(page|layout)\.tsx$/.test(n)) salida.push(ruta)
  }
  return salida
}
const rel = (r: string) => relative(RAIZ, r).split(sep).join('/')
const tieneTitulo = (ruta: string) => /export (const metadata\b|async function generateMetadata|function generateMetadata)/.test(readFileSync(ruta, 'utf8'))
/** Redirige siempre: sin JSX propio. */
const soloRedirige = (ruta: string) => {
  const f = readFileSync(ruta, 'utf8')
  return /\b(permanentRedirect|redirect)\(/.test(f) && !/return\s*\(?\s*</.test(f) && !/<main|<section|<div/.test(f)
}

const todos = archivos(APP)
const paginas = todos.filter((r) => r.endsWith(`${sep}page.tsx`))
const layouts = todos.filter((r) => r.endsWith(`${sep}layout.tsx`) && join(APP, 'layout.tsx') !== r)

/** El layout con título más cercano hacia arriba (sin contar el raíz). */
function layoutMasCercano(pagina: string): string | null {
  let dir = dirname(pagina)
  while (dir.startsWith(APP) && dir !== APP) {
    const layout = join(dir, 'layout.tsx')
    if (layouts.includes(layout) && tieneTitulo(layout)) return layout
    dir = dirname(dir)
  }
  return null
}

/**
 * El título del layout vale para esta página si es solo suyo: ninguna otra página que dependa de él (sin título propio y sin otro
 * layout más cerca) cuelga de ese mismo layout. Si dos comparten, comparten el título y no se distinguen.
 */
function layoutPropio(pagina: string): string | null {
  const layout = layoutMasCercano(pagina)
  if (!layout) return null
  const dependen = paginas.filter((p) => !tieneTitulo(p) && layoutMasCercano(p) === layout)
  return dependen.length === 1 ? layout : null
}

describe('LS364 · títulos de pestaña', () => {
  it('toda página tiene su título: propio o de un layout que es solo suyo', () => {
    const sin = paginas
      .filter((p) => !tieneTitulo(p) && !layoutPropio(p) && !soloRedirige(p) && !(rel(p) in CON_EL_TITULO_POR_DEFECTO))
      .map(rel)
    expect(sin, 'páginas que se verían con el título de la portada').toEqual([])
  })

  it('la lista de las que usan el título por defecto no tiene sobrantes', () => {
    for (const ruta of Object.keys(CON_EL_TITULO_POR_DEFECTO)) {
      const abs = join(RAIZ, ruta)
      expect(paginas, `${ruta} ya no existe`).toContain(abs)
      expect(tieneTitulo(abs), `${ruta} ya tiene título: sacala de la lista`).toBe(false)
    }
  })

  it('las páginas de /admin no se quedan con el título genérico del layout: cada una dice su sección', () => {
    for (const p of paginas.filter((r) => r.includes(`${sep}admin${sep}`) && !soloRedirige(r))) {
      if (rel(p) === 'app/admin/page.tsx') continue // la portada del panel: «Administración»
      expect(tieneTitulo(p), `${rel(p)} sin título propio`).toBe(true)
    }
  })
})
