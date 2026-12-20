/**
 * LS304 · XSS: dónde puede entrar HTML a la página, y que no entre texto de nadie.
 *
 * React escapa todo texto. Los únicos caminos para meter HTML son `dangerouslySetInnerHTML` (y sus parientes del DOM),
 * así que se fijan acá: hoy son DOS, el script del tema (una constante) y la salida de KaTeX (con `trust: false`).
 * Un tercero tiene que pasar por esta lista y por una revisión.
 */
import { readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'
import { parsearMarkdown, parsearEnLinea } from '@/lib/markdown-explicacion'

const RAIZ = path.resolve(__dirname, '..')
const leer = (rel: string) => leerFuente(path.join(RAIZ, rel))
function archivos(dir: string, ext: RegExp): string[] {
  return readdirSync(path.join(RAIZ, dir)).flatMap((n) => {
    if (n === 'node_modules' || n === '.next') return []
    const rel = `${dir}/${n}`
    if (statSync(path.join(RAIZ, rel)).isDirectory()) return archivos(rel, ext)
    return ext.test(n) && !/\.test\.tsx?$/.test(n) ? [rel] : []
  })
}
const CODIGO = ['app', 'components', 'lib'].flatMap((d) => archivos(d, /\.(ts|tsx)$/))

describe('LS304 · los únicos caminos para meter HTML', () => {
  it('dangerouslySetInnerHTML sólo en el layout (script del tema) y en el renderer de fórmulas', () => {
    const usan = CODIGO.filter((f) => /dangerouslySetInnerHTML/.test(leer(f))).sort()
    expect(usan).toEqual(['app/layout.tsx', 'components/latex-renderer.tsx'])
  })

  it('ni innerHTML, outerHTML, insertAdjacentHTML, document.write, eval ni new Function en el código de la app', () => {
    const malos = CODIGO.filter((f) => /\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML\(|document\.write\(|\beval\(|new Function\(/.test(leer(f)))
    expect(malos).toEqual([])
  })

  it('el script del tema es una constante: sólo lleva la clave del tema', () => {
    const tema = leer('lib/tema.ts')
    expect(tema).toMatch(/export const SCRIPT_TEMA = `[^`$]*\$\{CLAVE_TEMA\}[^`$]*`/)
    expect(leer('app/layout.tsx')).toMatch(/__html: SCRIPT_TEMA/)
  })

  it('las fórmulas se dibujan con OPCIONES_KATEX (trust apagado) y el renderer no enciende nada', () => {
    const r = leer('components/latex-renderer.tsx')
    expect(r).toMatch(/\.\.\.OPCIONES_KATEX/)
    expect(r).not.toMatch(/\btrust:\s*true/)
    expect(leer('lib/katex-opciones.ts')).toMatch(/trust: false/)
    const sitios = CODIGO.filter((f) => /renderToString\(/.test(leer(f)) && /katex/.test(leer(f)))
    expect(sitios).toEqual(['components/latex-renderer.tsx'])
  })

  it('ningún href, src ni redirección se arma con un javascript: ni un data: en el código', () => {
    const malos = CODIGO.filter((f) => /['"`]\s*(javascript|vbscript):/i.test(leer(f)))
    expect(malos).toEqual([])
  })
})

describe('LS304 · lo que escribe la IA o una persona sale como texto', () => {
  const HOSTILES = [
    '<img src=x onerror=alert(1)>',
    '<script>alert(1)</script>',
    '[clic](javascript:alert(1))',
    '**<b onmouseover=alert(1)>x</b>**',
    '`<iframe src=//evil.example>`',
    '> <a href="javascript:alert(1)">x</a>',
    '- <svg onload=alert(1)>',
    '# <style>*{display:none}</style>',
  ]
  const TIPOS_EN_LINEA = new Set(['texto', 'formula', 'codigo', 'negrita', 'cursiva'])
  const TIPOS_DE_BLOQUE = new Set(['parrafo', 'encabezado', 'lista', 'codigo', 'cita', 'separador'])

  function nodos(en: unknown, salida: { tipo: string }[] = []): { tipo: string }[] {
    if (Array.isArray(en)) en.forEach((x) => nodos(x, salida))
    else if (en && typeof en === 'object') {
      const o = en as Record<string, unknown>
      if (typeof o.tipo === 'string') salida.push({ tipo: o.tipo })
      for (const v of Object.values(o)) if (typeof v === 'object') nodos(v, salida)
    }
    return salida
  }

  it.each(HOSTILES)('%s: el parser no produce nada más que texto, formulas, código, negrita y cursiva', (fuente) => {
    const todos = [...nodos(parsearMarkdown(fuente)), ...nodos(parsearEnLinea(fuente))]
    expect(todos.length).toBeGreaterThan(0)
    for (const n of todos) expect(TIPOS_EN_LINEA.has(n.tipo) || TIPOS_DE_BLOQUE.has(n.tipo), n.tipo).toBe(true)
  })

  it('el componente de la explicación no arma enlaces ni imágenes', () => {
    const c = leer('components/explicacion-markdown.tsx')
    expect(c).not.toMatch(/<a[\s>]|<img|href=|dangerously/)
  })
})

describe('LS304 · content/**/*.md (ayuda, novedades, portada)', () => {
  const MD = ['content/ayuda', 'content/novedades', 'content/portada'].flatMap((d) => archivos(d, /\.md$/))
  it('hay guías que revisar', () => expect(MD.length).toBeGreaterThan(10))

  it.each(MD)('%s: sin HTML crudo ni javascript:, `accion` interna e imágenes sólo de /ayuda/ o /portada/', (rel) => {
    const texto = leer(rel).replace(/<!--[\s\S]*?-->/g, '')
    expect(texto, 'etiquetas HTML').not.toMatch(/<\/?(script|iframe|object|embed|style|img|a|svg|form|link)\b/i)
    expect(texto, 'javascript:').not.toMatch(/javascript:|vbscript:|data:text/i)
    for (const m of texto.matchAll(/^accion:\s*(.+)$/gm)) expect(m[1].trim(), 'accion').toMatch(/^\/(?!\/)/)
    for (const m of texto.matchAll(/!\[[^\]]*\]\(([^)]*)\)/g)) expect(m[1], 'imagen').toMatch(/^\/(ayuda|portada)\//)
  })
})
