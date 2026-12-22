/**
 * Guardia de LS236 (auditoría estática, AST de TypeScript, en `app/` y `components/` salvo `components/ui/`):
 *  1. Íconos de lucide-react: la versión que usamos pone `aria-hidden="true"` sola cuando el ícono no lleva `aria-label`, `title` ni `role`
 *     (se comprueba abajo contra el código de la librería). Entonces no hay que repetirlo; un ícono con `aria-label` propio se juzga como nombre.
 *  2. `<img>` y `next/image` con `alt` (puede ser `alt=""` si es decorativa), y sin un `alt` que repita la leyenda o el texto de al lado.
 *  3. Botones y enlaces que solo tienen un ícono llevan `aria-label`, `title` o `aria-labelledby`.
 *
 * No juzga: hijos que son expresiones o componentes que no son íconos (pueden traer texto), ni `<svg>` en línea.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')
const BOTONES = new Set(['button', 'Button', 'Boton', 'a', 'Link'])

function archivos(dir: string): string[] {
  const salida: string[] = []
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const ruta = join(dir, e.name)
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || relative(RAIZ, ruta).replace(/\\/g, '/') === 'components/ui') continue
      salida.push(...archivos(ruta))
    } else if (e.name.endsWith('.tsx') && !/\.test\./.test(e.name)) salida.push(ruta)
  }
  return salida
}

export function auditar(rel: string, fuente: string) {
  const sf = ts.createSourceFile(rel, fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const iconos = new Set<string>()
  const imagenes = new Set(['img'])
  sf.forEachChild((n) => {
    if (!ts.isImportDeclaration(n) || !ts.isStringLiteral(n.moduleSpecifier)) return
    const m = n.moduleSpecifier.text
    if (m === 'lucide-react' && n.importClause?.namedBindings && ts.isNamedImports(n.importClause.namedBindings)) n.importClause.namedBindings.elements.forEach((e) => iconos.add(e.name.text))
    if (m === 'next/image' && n.importClause?.name) imagenes.add(n.importClause.name.text)
  })
  const atributos = (el: ts.JsxOpeningLikeElement) =>
    new Map(el.attributes.properties.filter(ts.isJsxAttribute).map((a) => [a.name.getText(), a.initializer && ts.isStringLiteral(a.initializer) ? a.initializer.text : a.initializer ? a.initializer.getText() : ''] as const))
  const hayExpansion = (el: ts.JsxOpeningLikeElement) => el.attributes.properties.some(ts.isJsxSpreadAttribute)
  const sinAlt: string[] = []
  const altRepetido: string[] = []
  const soloIcono: string[] = []
  const donde = (n: ts.Node) => `${rel}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`

  const textoDe = (n: ts.JsxElement) => n.children.filter(ts.isJsxText).map((t) => t.getText().replace(/\s+/g, ' ').trim()).join(' ').trim()
  const visitar = (n: ts.Node) => {
    const el = ts.isJsxSelfClosingElement(n) ? n : ts.isJsxElement(n) ? n.openingElement : null
    if (el) {
      const tag = el.tagName.getText()
      const a = atributos(el)
      if (imagenes.has(tag) && !hayExpansion(el)) {
        if (!a.has('alt')) sinAlt.push(`${donde(n)} <${tag}>`)
        else {
          const alt = a.get('alt') as string
          const padre = n.parent
          if (alt !== '' && ts.isJsxElement(padre)) {
            const hermanos = padre.children.filter((c): c is ts.JsxElement => ts.isJsxElement(c) && /^(figcaption|p|span|h[1-6])$/.test(c.openingElement.tagName.getText()))
            const leyendas = [textoDe(padre), ...hermanos.map((h) => h.children.map((c) => (ts.isJsxExpression(c) && c.expression ? `{${c.expression.getText()}}` : c.getText().trim())).join('').trim())]
            if (leyendas.some((l) => l && (l === alt || (!alt.startsWith('{') && l.toLowerCase() === alt.toLowerCase())))) altRepetido.push(`${donde(n)} alt ${alt} repite el texto de al lado`)
          }
        }
      }
      if (BOTONES.has(tag) && ts.isJsxElement(n) && !hayExpansion(el)) {
        let texto = false
        let otro = false
        let icono = false
        for (const c of n.children) {
          if (ts.isJsxText(c)) texto ||= c.getText().trim() !== ''
          else if (ts.isJsxExpression(c)) otro ||= !!c.expression
          else {
            const nombre = ts.isJsxElement(c) ? c.openingElement.tagName.getText() : (c as ts.JsxSelfClosingElement).tagName.getText()
            if (iconos.has(nombre)) icono = true
            else otro = true
          }
        }
        if (icono && !texto && !otro && !a.has('aria-label') && !a.has('title') && !a.has('aria-labelledby')) soloIcono.push(`${donde(n)} <${tag}> con un ícono y sin nombre`)
      }
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return { sinAlt, altRepetido, soloIcono }
}

// EQB5.1 · Se resuelve con Node (también a través de una junction), no con una ruta a `node_modules` armada a mano.
const require = createRequire(import.meta.url)

describe('LS236 · íconos, imágenes y botones de solo ícono', () => {
  it('lucide-react oculta sus íconos solo cuando no llevan nombre propio (si cambia, hay que repetir aria-hidden)', () => {
    const icon = readFileSync(require.resolve('lucide-react/dist/esm/Icon.js'), 'utf8')
    expect(icon).toMatch(/!children && !hasA11yProp\(rest\) && \{ "aria-hidden": "true" \}/)
  })

  const todos = [...archivos(join(RAIZ, 'app')), ...archivos(join(RAIZ, 'components'))].map((f) => auditar(relative(RAIZ, f).replace(/\\/g, '/'), leerFuente(f)))

  it('ninguna imagen queda sin alt', () => expect(todos.flatMap((t) => t.sinAlt)).toEqual([]))
  it('ningún alt repite la leyenda o el texto de al lado', () => expect(todos.flatMap((t) => t.altRepetido)).toEqual([]))
  it('ningún botón o enlace de solo ícono queda sin nombre', () => expect(todos.flatMap((t) => t.soloIcono)).toEqual([]))

  it('la guardia detecta los tres casos (si no, está ciega)', () => {
    const r = auditar(
      'x.tsx',
      `import { X } from 'lucide-react'
       import Image from 'next/image'
       const A = () => <figure><Image src="a" width={1} height={1} /><Image src={p.src} alt={p.alt} /><figcaption>{p.alt}</figcaption></figure>
       const B = () => <button><X /></button>
       const C = () => <button aria-label="Cerrar"><X /></button>
       const D = () => <button><X /> Cerrar</button>`,
    )
    expect(r.sinAlt).toHaveLength(1)
    expect(r.altRepetido).toHaveLength(1)
    expect(r.soloIcono).toHaveLength(1)
  })
})
