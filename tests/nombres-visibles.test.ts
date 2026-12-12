/**
 * Guardia de WCAG 2.5.3 «Etiqueta en el nombre» (LS217). Un enlace o botón con `aria-label` Y con texto visible adentro tiene que
 * llamarse como se lee: el `aria-label` empieza por ese texto (mayúsculas y signos aparte). Si no, quien usa reconocimiento de voz
 * («tocar Pagar el mes») no lo encuentra, y el lector dice otra cosa que la pantalla.
 *
 * Lo que mira (AST de TypeScript, en `app/` y `components/`, menos `components/ui/` (solo esa) y `components/admin/nav-admin.tsx`):
 *  - elementos `Link`, `a`, `button`, `Button` y `Boton`;
 *  - con `aria-label` literal, o resuelto desde `lib/textos.ts` (`T.algo` o `T.algo(…)`, las funciones con un argumento de muestra);
 *  - y con hijos de texto: texto literal o `{T.algo}` resuelto igual.
 *
 * Lo que NO mira, a propósito: los ternarios y las variables locales (no se resuelven sin ejecutar), y los botones que solo tienen ícono.
 * Esos casos se revisan a mano (ver docs/informes). La lista `CONOCIDOS` solo puede achicarse.
 */
import { readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import * as textos from '@/lib/textos'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')
const ETIQUETAS = new Set(['Link', 'a', 'button', 'Button', 'Boton'])
const MUESTRA = 'Ejemplo'
const EXCLUIDOS = new Set(['components/admin/nav-admin.tsx'])
/**
 * LS217b · Nombres que CONTIENEN el texto visible pero no empiezan por él, a propósito: lo visible es un número, una letra o una
 * inicial, y ahí un nombre largo es más útil que el número solo («Pregunta 3: sin responder», «Hueco 2: palabra. Tocalo para sacarla.»,
 * «Marcar la opción A como correcta», «Avisos: 3 sin leer», «Abrir el menú de tu cuenta»). Su texto visible no se resuelve desde
 * `lib/textos` (variables locales), así que la guardia no los juzga: esta lista deja constancia de que se revisaron y por qué.
 */
const EXCEPCIONES: { archivo: string; motivo: string }[] = [
  { archivo: 'components/quiz-answer-inputs/gaps-input.tsx', motivo: 'el hueco muestra la palabra elegida; el nombre dice qué hueco es y cómo sacarla' },
  { archivo: 'components/quiz-answer-inputs/multiple-choice-input.tsx', motivo: 'la insignia es la letra de la opción; el nombre dice qué hace marcarla' },
  { archivo: 'components/docente/grupo/en-vivo.tsx', motivo: 'la casilla muestra el número; el nombre dice de qué pregunta y en qué estado está' },
  { archivo: 'components/sistema/campanita.tsx', motivo: 'la cifra es la cantidad de avisos; el nombre dice cuántos sin leer' },
  { archivo: 'components/caparazon/menu-usuario.tsx', motivo: 'la inicial del avatar es decorativa (aria-hidden); el nombre dice qué abre' },
]

/** Casos que todavía no cumplen. Solo se achica: si uno se arregla, el test falla hasta sacarlo de acá. */
const CONOCIDOS: string[] = []

const normalizar = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()

function archivos(dir: string): string[] {
  const raiz = relative(RAIZ, dir).replace(/\\/g, '/')
  const salida: string[] = []
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const ruta = join(dir, e.name)
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || `${raiz}/${e.name}` === 'components/ui') continue
      salida.push(...archivos(ruta))
    } else if (e.name.endsWith('.tsx') && !/\.test\./.test(e.name)) salida.push(ruta)
  }
  return salida
}

/** El texto de `T.a.b` o `T.a.b(...)` si `T` viene de `lib/textos`; null si no se puede resolver. */
function resolver(expr: ts.Expression, alias: Map<string, string>): string | null {
  if (ts.isStringLiteralLike(expr)) return expr.text
  const llamada = ts.isCallExpression(expr) ? expr : null
  const objetivo = llamada ? llamada.expression : expr
  const camino: string[] = []
  let actual: ts.Expression = objetivo
  while (ts.isPropertyAccessExpression(actual)) {
    camino.unshift(actual.name.text)
    actual = actual.expression
  }
  if (!ts.isIdentifier(actual)) return null
  const exportado = alias.get(actual.text)
  if (!exportado) return null
  let valor: unknown = (textos as Record<string, unknown>)[exportado]
  for (const k of camino) valor = (valor as Record<string, unknown> | undefined)?.[k]
  if (typeof valor === 'string') return llamada ? null : valor
  if (typeof valor === 'function' && llamada) {
    try {
      // LS373b: cada argumento que también sale de lib/textos se resuelve (así `conContexto(T.cerrar, nombre)` da
      // «Cerrar: Ejemplo» y se compara con el texto visible); los demás quedan como muestra.
      const args = llamada.arguments.map((a) => resolver(a, alias) ?? MUESTRA)
      while (args.length < (valor.length || 1)) args.push(MUESTRA)
      return String((valor as (...a: unknown[]) => unknown)(...args))
    } catch {
      return null
    }
  }
  return null
}

interface Caso {
  archivo: string
  linea: number
  etiqueta: string
  visible: string
}

function casosDe(ruta: string): Caso[] {
  const rel = relative(RAIZ, ruta).replace(/\\/g, '/')
  if (EXCLUIDOS.has(rel)) return []
  return casosDeFuente(rel, leerFuente(ruta))
}

/** `cond ? undefined : X` (nombre que se apaga mientras el botón está ocupado): se juzga el `X`. */
const esNulo = (e: ts.Expression) => (ts.isIdentifier(e) && e.text === 'undefined') || e.kind === ts.SyntaxKind.NullKeyword

function casosDeFuente(rel: string, fuente: string): Caso[] {
  const ruta = rel
  const sf = ts.createSourceFile(ruta, fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const alias = new Map<string, string>()
  sf.forEachChild((n) => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier) && n.moduleSpecifier.text === '@/lib/textos' && n.importClause?.namedBindings && ts.isNamedImports(n.importClause.namedBindings)) {
      for (const e of n.importClause.namedBindings.elements) alias.set(e.name.text, (e.propertyName ?? e.name).text)
    }
  })
  const casos: Caso[] = []
  const visitar = (n: ts.Node) => {
    if (ts.isJsxElement(n) && ETIQUETAS.has(n.openingElement.tagName.getText())) {
      const atributo = n.openingElement.attributes.properties.find((p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText() === 'aria-label')
      if (atributo?.initializer) {
        let expresion = ts.isJsxExpression(atributo.initializer) ? atributo.initializer.expression : undefined
        let condicion: string | null = null
        if (expresion && ts.isConditionalExpression(expresion) && esNulo(expresion.whenTrue)) {
          condicion = expresion.condition.getText()
          expresion = expresion.whenFalse
        }
        const valor = ts.isStringLiteral(atributo.initializer) ? atributo.initializer.text : expresion ? resolver(expresion, alias) : null
        // Un hijo que no es texto resoluble (ternario, variable, ícono con texto al lado) hace que no se juzgue: solo se mira cuando todo el texto visible se conoce.
        let visible: string | null = ''
        for (const hijo of n.children) {
          if (ts.isJsxText(hijo)) visible += hijo.getText().replace(/\s+/g, ' ')
          else if (ts.isJsxExpression(hijo) && hijo.expression) {
            // El mismo ternario en el texto visible: con la condición apagada, se lee la rama falsa.
            const e = condicion !== null && ts.isConditionalExpression(hijo.expression) && hijo.expression.condition.getText() === condicion ? hijo.expression.whenFalse : hijo.expression
            const t = resolver(e, alias)
            if (t === null) {
              visible = null
              break
            }
            visible += t
          } else if (ts.isJsxElement(hijo) || ts.isJsxSelfClosingElement(hijo)) {
            // un ícono (Svg de lucide) no suma texto; cualquier otro elemento hace que no se juzgue
            const nombre = ts.isJsxElement(hijo) ? hijo.openingElement.tagName.getText() : hijo.tagName.getText()
            if (/^[A-Z]/.test(nombre) && !/^(Cargando|Distintivo)/.test(nombre)) continue
            visible = null
            break
          }
        }
        if (valor !== null && visible !== null && visible.trim()) casos.push({ archivo: rel, linea: sf.getLineAndCharacterOfPosition(n.getStart()).line + 1, etiqueta: valor, visible: visible.trim() })
      }
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return casos
}

describe('WCAG 2.5.3 · el aria-label empieza por el texto visible', () => {
  const todos = [...archivos(join(RAIZ, 'app')), ...archivos(join(RAIZ, 'components'))].flatMap(casosDe)

  it('la guardia encuentra casos (si no, está ciega)', () => {
    expect(todos.length).toBeGreaterThan(10)
  })

  it('ningún enlace o botón se llama distinto de lo que dice', () => {
    const malos = todos.filter((c) => !normalizar(c.etiqueta).startsWith(normalizar(c.visible))).map((c) => `${c.archivo}:${c.linea} · aria-label «${c.etiqueta}» vs texto «${c.visible}»`)
    expect(malos.filter((m) => !CONOCIDOS.some((k) => m.startsWith(k)))).toEqual([])
  })

  it('la lista de conocidos no tiene entradas viejas', () => {
    const malos = todos.filter((c) => !normalizar(c.etiqueta).startsWith(normalizar(c.visible))).map((c) => `${c.archivo}:${c.linea}`)
    expect(CONOCIDOS.filter((k) => !malos.some((m) => m.startsWith(k)))).toEqual([])
  })

  it('las excepciones revisadas existen y siguen usando aria-label', () => {
    for (const e of EXCEPCIONES) expect(leerFuente(join(RAIZ, e.archivo)), e.archivo).toContain('aria-label')
  })

  it('la guardia real marca el caso del logo del admin y deja pasar el arreglo', () => {
    const malo = casosDeFuente('x.tsx', `const A = () => <a aria-label="Panel de administrador">MaestrIA</a>`)
    expect(malo).toHaveLength(1)
    expect(normalizar(malo[0].etiqueta).startsWith(normalizar(malo[0].visible))).toBe(false)
    const bueno = casosDeFuente('x.tsx', `const A = () => <a aria-label="MaestrIA: panel de administrador">MaestrIA</a>`)
    expect(normalizar(bueno[0].etiqueta).startsWith(normalizar(bueno[0].visible))).toBe(true)
  })

  it('LS373b: resuelve los argumentos de conContexto y marca la acción que no coincide con lo visible', () => {
    const f = (accion: string, visible: string) =>
      casosDeFuente('x.tsx', `import { ETIQUETAS_ACCESIBLES } from '@/lib/textos'\nconst A = () => <button aria-label={ETIQUETAS_ACCESIBLES.conContexto('${accion}', nombre)}>${visible}</button>`)
    const bien = f('Borrar', 'Borrar')
    expect(bien).toHaveLength(1)
    expect(bien[0].etiqueta).toBe('Borrar: Ejemplo')
    expect(normalizar(bien[0].etiqueta).startsWith(normalizar(bien[0].visible))).toBe(true)
    const mal = f('Borrar', 'Reabrir')
    expect(normalizar(mal[0].etiqueta).startsWith(normalizar(mal[0].visible))).toBe(false)
  })

  it('juzga la rama «no ocupado» de cond ? undefined : X contra el texto visible', () => {
    const f = (v: string) => casosDeFuente('x.tsx', `const A = () => <button aria-label={busy ? undefined : 'Rehacer el cuestionario'}>{busy ? 'Rehaciendo…' : '${v}'}</button>`)
    expect(f('Rehacer')).toHaveLength(1)
    expect(normalizar(f('Rehacer')[0].etiqueta).startsWith(normalizar(f('Rehacer')[0].visible))).toBe(true)
    expect(normalizar(f('Otra cosa')[0].etiqueta).startsWith(normalizar(f('Otra cosa')[0].visible))).toBe(false)
  })
})
