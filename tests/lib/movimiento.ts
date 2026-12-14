/**
 * LS410 · Analizador de fuente: movimiento y `prefers-reduced-motion`.
 *
 *  - `framer-sin-reducido`: el archivo importa `framer-motion` / `motion/react` pero no llama a `useReducedMotion()` ni monta un
 *    `MotionConfig reducedMotion=…`. Con movimiento reducido las animaciones propias no pueden desplazar ni escalar.
 *  - `reducido-sin-llamar`: importa `useReducedMotion` y nunca lo llama.
 *  - `scroll-suave-fijo`: `behavior: 'smooth'` escrito como literal (en un `scrollIntoView`, `scrollTo`, `scrollBy`): tiene que
 *    depender de la preferencia (`reducido ? 'auto' : 'smooth'`).
 *  - `animate-sin-motion-reduce`: una utilidad `animate-*` (salvo `animate-none`) en una cadena de clases sin `motion-reduce:`.
 *  - `animacion-sin-animate-in`: `fade-in-*`, `zoom-in-*`, `slide-in-from-*` (utilidades de tw-animate-css) en una cadena sin `animate-in`: no hacen nada,
 *    son restos que parecen una animación y no lo son.
 *  - `scroll-smooth-fijo`: la clase `scroll-smooth` suelta (usá `motion-safe:scroll-smooth`).
 */
import ts from 'typescript'

export type Motivo = 'framer-sin-reducido' | 'reducido-sin-llamar' | 'scroll-suave-fijo' | 'animate-sin-motion-reduce' | 'scroll-smooth-fijo' | 'animacion-sin-animate-in'
export type Hallazgo = { linea: number; motivo: Motivo }

const MODULOS = new Set(['framer-motion', 'motion/react', 'motion'])
const ANIMATE = /(?<![\w:-])animate-(?!none\b)[\w[\]./-]+/
const RESTO_DE_ANIMACION = /(?<![\w:-])(?:fade-in|zoom-in|slide-in-from-[a-z]+)(?:-\d+)?(?![\w-])/
const SCROLL_SMOOTH = /(?<![\w:-])scroll-smooth\b/

export function analizarMovimiento(codigo: string): Hallazgo[] {
  const sf = ts.createSourceFile('x.tsx', codigo, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const salida: Hallazgo[] = []
  const linea = (n: ts.Node) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1
  let importaMotion: ts.Node | null = null
  let importaReducido: ts.Node | null = null
  let llamaReducido = false
  let configReducido = false

  const visitar = (n: ts.Node) => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
      if (MODULOS.has(n.moduleSpecifier.text)) {
        importaMotion ??= n
        const nb = n.importClause?.namedBindings
        if (nb && ts.isNamedImports(nb) && nb.elements.some((e) => (e.propertyName ?? e.name).text === 'useReducedMotion')) importaReducido ??= n
      }
    }
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'useReducedMotion') llamaReducido = true
    if ((ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) && n.tagName.getText(sf) === 'MotionConfig' && /reducedMotion/.test(n.attributes.getText(sf))) configReducido = true
    if (ts.isPropertyAssignment(n) && n.name.getText(sf) === 'behavior' && ts.isStringLiteral(n.initializer) && n.initializer.text === 'smooth') {
      salida.push({ linea: linea(n), motivo: 'scroll-suave-fijo' })
    }
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) {
      const t = n.text
      if (ANIMATE.test(t) && !/motion-reduce:/.test(t)) salida.push({ linea: linea(n), motivo: 'animate-sin-motion-reduce' })
      if (RESTO_DE_ANIMACION.test(t) && !/(?<![\w:-])animate-in\b/.test(t)) salida.push({ linea: linea(n), motivo: 'animacion-sin-animate-in' })
      if (SCROLL_SMOOTH.test(t)) salida.push({ linea: linea(n), motivo: 'scroll-smooth-fijo' })
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  if (importaMotion && !llamaReducido && !configReducido) salida.push({ linea: linea(importaMotion), motivo: 'framer-sin-reducido' })
  if (importaReducido && !llamaReducido) salida.push({ linea: linea(importaReducido), motivo: 'reducido-sin-llamar' })
  return salida.sort((a, b) => a.linea - b.linea)
}

/** `@keyframes` y `animation:` en un CSS que no tiene su `@media (prefers-reduced-motion…)`. */
export function analizarCss(css: string): Hallazgo[] {
  const anima = /@keyframes|(?<![\w-])animation(?:-name)?\s*:/.test(css)
  if (anima && !/prefers-reduced-motion/.test(css)) return [{ linea: 1, motivo: 'animate-sin-motion-reduce' }]
  return []
}
