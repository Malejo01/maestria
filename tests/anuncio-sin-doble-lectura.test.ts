/**
 * LS133 · `<Anuncio texto={X} />` (components/sistema/anuncio.tsx) es la copia que lee el lector de pantalla: una región
 * `sr-only` siempre montada. El aviso visible con el mismo texto tiene que llevar `aria-hidden`, o se lee dos veces.
 *
 * La guardia lee `app/` y `components/` (sin `components/ui/` ni tests) con el parser de TypeScript. En cada componente que
 * usa `<Anuncio texto={EXPR}>`, cualquier `{EXPR}` que aparezca como hijo JSX en otro lugar del MISMO componente tiene que
 * estar dentro de un elemento con `aria-hidden` (propio o de un ancestro dentro del JSX). Se compara el texto de la
 * expresión sin espacios. Además de la expresión entera se prueban sus ramas: en `cond ? X : null` y en `cond && X` también
 * cuenta `{X}`.
 *
 * Límites: no sigue valores a través de variables (`const t = mensaje` y `{t}`), ni textos armados con otra expresión.
 * Tampoco descompone `??`, `||` ni `?.` (solo `?:` y `&&`), ni un spread de props, ni un `Anuncio` importado con otro nombre; y los
 * componentes anidados dentro de otro se cuentan como uno solo (el de la función más externa). Un `aria-hidden` dinámico
 * (`aria-hidden={!visible}`) cuenta como NO oculto: salta y se decide a mano (se arregla o se justifica en la lista).
 */
import { readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

export type DobleLectura = { linea: number; expresion: string }

const normal = (n: ts.Node) => n.getText().replace(/\s+/g, '')
const sinParentesis = (n: ts.Expression): ts.Expression => (ts.isParenthesizedExpression(n) ? sinParentesis(n.expression) : n)

/** Una rama que no es texto a repetir: `null`, `undefined` o un literal. */
const esDescartable = (r: ts.Expression) =>
  r.kind === ts.SyntaxKind.NullKeyword || ts.isStringLiteralLike(r) || (ts.isIdentifier(r) && r.text === 'undefined')

/** La expresión y sus ramas (`cond ? X : null`, `cond && X`) que se buscan en el aviso visible. */
function candidatas(e: ts.Expression): string[] {
  const e1 = sinParentesis(e)
  const salida = [normal(e1)]
  const ramas: ts.Expression[] = ts.isConditionalExpression(e1)
    ? [e1.whenTrue, e1.whenFalse]
    : ts.isBinaryExpression(e1) && e1.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
      ? [e1.right]
      : []
  for (const rama of ramas) {
    const r = sinParentesis(rama)
    if (!esDescartable(r)) salida.push(...candidatas(r))
  }
  return salida
}

const esAnuncio = (n: ts.Node): n is ts.JsxSelfClosingElement | ts.JsxOpeningElement =>
  (ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) && n.tagName.getText() === 'Anuncio'

function textoDe(n: ts.JsxSelfClosingElement | ts.JsxOpeningElement): ts.Expression | null {
  for (const a of n.attributes.properties) {
    if (ts.isJsxAttribute(a) && a.name.getText() === 'texto' && a.initializer && ts.isJsxExpression(a.initializer)) return a.initializer.expression ?? null
  }
  return null
}

/** ¿Este `aria-hidden` oculta de verdad? Solo `aria-hidden`, `aria-hidden="true"` y `aria-hidden={true}`; lo dinámico no cuenta. */
function ocultaDeVerdad(v: ts.JsxAttributeValue | undefined): boolean {
  if (!v) return true
  if (ts.isStringLiteral(v)) return v.text === 'true'
  return ts.isJsxExpression(v) && v.expression !== undefined && v.expression.kind === ts.SyntaxKind.TrueKeyword
}

/** ¿Algún ancestro (hasta el componente) tiene un `aria-hidden` que oculta de verdad? Uno que no oculta no corta: se sigue con el resto. */
function ocultoAlLector(n: ts.Node, tope: ts.Node): boolean {
  for (let p: ts.Node | undefined = n.parent; p && p !== tope; p = p.parent) {
    const apertura = ts.isJsxElement(p) ? p.openingElement : ts.isJsxSelfClosingElement(p) ? p : null
    if (!apertura) continue
    for (const a of apertura.attributes.properties) {
      if (!ts.isJsxAttribute(a) || a.name.getText() !== 'aria-hidden') continue
      if (ocultaDeVerdad(a.initializer)) return true
      break
    }
  }
  return false
}

/** El componente que contiene el nodo: la función más externa que lo contiene dentro del archivo. */
function componenteDe(n: ts.Node): ts.Node {
  let funcion: ts.Node = n
  for (let p: ts.Node | undefined = n.parent; p; p = p.parent) if (ts.isFunctionLike(p)) funcion = p
  return funcion
}

/** Los avisos visibles que repiten el texto de un `<Anuncio>` sin estar ocultos al lector de pantalla. */
export function avisosQueSeLeenDosVeces(fuente: string): DobleLectura[] {
  const sf = ts.createSourceFile('a.tsx', fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const anuncios: { expr: ts.Expression; comp: ts.Node }[] = []
  const hijos: ts.JsxExpression[] = []
  const visitar = (n: ts.Node) => {
    if (esAnuncio(n)) {
      const e = textoDe(n)
      if (e) anuncios.push({ expr: e, comp: componenteDe(n) })
    }
    // Un `{EXPR}` como hijo de un elemento (no un valor de atributo).
    if (ts.isJsxExpression(n) && n.expression && (ts.isJsxElement(n.parent) || ts.isJsxFragment(n.parent))) hijos.push(n)
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  const halladas: DobleLectura[] = []
  for (const { expr, comp } of anuncios) {
    const buscadas = new Set(candidatas(expr))
    for (const h of hijos) {
      if (componenteDe(h) !== comp || !buscadas.has(normal(h.expression!))) continue
      if (!ocultoAlLector(h, comp)) halladas.push({ linea: sf.getLineAndCharacterOfPosition(h.getStart()).line + 1, expresion: normal(h.expression!) })
    }
  }
  return halladas
}

describe('el detector de avisos que se leen dos veces', () => {
  const a = (cuerpo: string) => avisosQueSeLeenDosVeces(`export function X() {\n${cuerpo}\n}`)

  it('marca el aviso visible con el mismo texto que el <Anuncio>, sin aria-hidden', () => {
    expect(a('return <div><Anuncio texto={mensaje} />{mensaje && <p className="x">{mensaje}</p>}</div>').map((r) => r.expresion)).toEqual(['mensaje'])
  })

  it('marca una expresión compuesta igual a la del <Anuncio>, aunque cambien los espacios', () => {
    expect(a('return <div><Anuncio texto={aviso && v(aviso)} /><p>{aviso   &&  v(aviso)}</p></div>')).toHaveLength(1)
  })

  it('marca la rama de un `cond ? X : null` y de un `cond && X`', () => {
    expect(a('return <div><Anuncio texto={link ? T.listo : null} />{link && <p>{T.listo}</p>}</div>')).toHaveLength(1)
    expect(a('return <div><Anuncio texto={ok && T.hecho} /><p>{T.hecho}</p></div>')).toHaveLength(1)
  })

  it('deja pasar el aviso con aria-hidden propio o de un ancestro', () => {
    expect(a('return <div><Anuncio texto={mensaje} /><p aria-hidden="true">{mensaje}</p></div>')).toEqual([])
    expect(a('return <div><Anuncio texto={mensaje} /><div aria-hidden><p>{mensaje}</p></div></div>')).toEqual([])
    expect(a('return <div><Anuncio texto={mensaje} /><div aria-hidden={true}><span><b>{mensaje}</b></span></div></div>')).toEqual([])
  })

  it('`aria-hidden="false"` no oculta nada', () => {
    expect(a('return <div><Anuncio texto={mensaje} /><p aria-hidden="false">{mensaje}</p></div>')).toHaveLength(1)
    expect(a('return <div><Anuncio texto={mensaje} /><p aria-hidden={false}>{mensaje}</p></div>')).toHaveLength(1)
  })

  it('LS133b · un `aria-hidden="false"` cerca no tapa a un ancestro que sí oculta', () => {
    expect(a('return <div><Anuncio texto={mensaje} /><div aria-hidden="true"><p aria-hidden="false">{mensaje}</p></div></div>')).toEqual([])
    expect(a('return <div><Anuncio texto={mensaje} /><div aria-hidden><p aria-hidden={false}>{mensaje}</p></div></div>')).toEqual([])
  })

  it('LS133b · un `aria-hidden` dinámico cuenta como no oculto (salta y se decide a mano)', () => {
    expect(a('return <div><Anuncio texto={mensaje} /><p aria-hidden={!visible}>{mensaje}</p></div>')).toHaveLength(1)
    expect(a('return <div><Anuncio texto={mensaje} /><p aria-hidden="yes">{mensaje}</p></div>')).toHaveLength(1)
    expect(a('return <div><Anuncio texto={mensaje} /><div aria-hidden={cond}><p>{mensaje}</p></div></div>')).toHaveLength(1)
  })

  it('deja pasar lo que no repite el texto: otra expresión, otro componente, un atributo', () => {
    expect(a('return <div><Anuncio texto={mensaje} /><p>{otro}</p></div>')).toEqual([])
    expect(a('return <div><Anuncio texto={mensaje} /><p title={mensaje}>x</p></div>')).toEqual([])
    expect(avisosQueSeLeenDosVeces('function A() { return <Anuncio texto={m} /> }\nfunction B() { return <p>{m}</p> }')).toEqual([])
  })

  it('un <Anuncio> sin `texto` o con un texto fijo no busca nada', () => {
    expect(a('return <div><Anuncio /><p>{mensaje}</p></div>')).toEqual([])
    expect(a('return <div><Anuncio texto="Listo" /><p>{mensaje}</p></div>')).toEqual([])
  })

  it('una rama nula o un literal no cuentan como texto repetido', () => {
    expect(a('return <div><Anuncio texto={cond ? T.a : null} /><p>{null}</p></div>')).toEqual([])
    expect(a('return <div><Anuncio texto={cond && "Listo"} /><p>{"Listo"}</p></div>')).toEqual([])
    expect(a('return <div><Anuncio texto={cond && `Listo`} /><p>{`Listo`}</p></div>')).toEqual([])
  })
})

function archivosTsx(carpeta: string, salida: string[] = []): string[] {
  for (const entrada of readdirSync(carpeta, { withFileTypes: true })) {
    if (entrada.name === 'node_modules' || entrada.name === '.next') continue
    const ruta = join(carpeta, entrada.name)
    if (entrada.isDirectory()) archivosTsx(ruta, salida)
    else if (entrada.name.endsWith('.tsx') && !/\.(test|spec)\./.test(entrada.name)) salida.push(ruta)
  }
  return salida
}

describe('LS133 · el aviso visible de un <Anuncio> va con aria-hidden', () => {
  const RAIZ = join(__dirname, '..')
  const archivos = ['app', 'components']
    .flatMap((carpeta) => archivosTsx(join(RAIZ, carpeta)))
    .map((ruta) => relative(RAIZ, ruta).replace(/\\/g, '/'))
    .filter((ruta) => !ruta.startsWith('components/ui/'))
  const fuentes = new Map(archivos.map((ruta) => [ruta, leerFuente(join(RAIZ, ruta), 'utf8')]))

  it('se están leyendo los archivos y hay usos del <Anuncio> (no pasa en vacío)', () => {
    expect(archivos.length).toBeGreaterThan(100)
    const conAnuncio = [...fuentes].filter(([, f]) => /<Anuncio\b/.test(f))
    expect(conAnuncio.length).toBeGreaterThanOrEqual(5)
  })

  it('ningún aviso visible repite el texto de un <Anuncio> sin aria-hidden', () => {
    const dobles = [...fuentes].flatMap(([ruta, fuente]) => avisosQueSeLeenDosVeces(fuente).map((d) => `${ruta}:${d.linea}  {${d.expresion}}`))
    expect(dobles, 'El lector lee dos veces un aviso que ya dice el <Anuncio>. Ponele aria-hidden="true" al visible:\n' + dobles.join('\n')).toEqual([])
  })
})
