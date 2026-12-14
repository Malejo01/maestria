/**
 * LS135 · Una región viva que puede quedar vacía y es absoluta (`<Anuncio />`, que es `sr-only`, o una etiqueta con
 * `empty:sr-only`) NO debe ser el último hijo de un contenedor con `space-y-*`. `sr-only` saca la región del flujo, pero
 * sigue siendo hijo: para `:last-child` el último es ella, así que el elemento real de antes ya no es el último y Tailwind le
 * pone el margen de abajo. Resultado: una separación de más al pie del contenedor, aun cuando la región está vacía (LS118a2
 * y LS118a3). Con `empty:hidden` pasaba lo mismo: también era hijo.
 *
 * Esta guardia lee `app/` y `components/` (sin `components/ui/` ni tests) con el parser de TypeScript y falla si un elemento
 * JSX con `space-y-*` en su `className` termina con una de esas regiones como último hijo JSX: directo, o como lado derecho de
 * un `cond && <…/>`, o en una rama de un ternario.
 *
 * Un `<Anuncio>` seguido solo de hijos que pueden no dibujarse (`{c && <p/>}`, `{c ? <p/> : null}`) también cuenta: sin ellos queda
 * último. Con `empty:sr-only` no se mira eso: se llena justo cuando el hijo de después falta, y no hay margen de más.
 *
 * Cómo se arregla: pasá la región a primer hijo, o el contenedor a `flex flex-col gap-*`.
 *
 * Qué NO mira (límites, a propósito): un componente que por dentro dibuja solo un `<Anuncio>` cuando no muestra nada (como
 * `PracticaExtra`): habría que seguir el componente a otro archivo; un fragmento `<>…</>` como último hijo; un `.map(...)`; un
 * `className` armado fuera del elemento (una variable) y el `space-y` aplicado por un selector del padre.
 * Lo que SÍ lee es el texto escrito del `className`: un literal dentro de `cn(...)`, una plantilla con `space-y` o un `space-y`
 * condicional (`cond && 'space-y-4'`) se marcan; el condicional cuenta como si siempre se aplicara (puede haber un falso
 * positivo, no uno omitido). Lo que no ve es un `space-y` que llega por una variable o un helper, o armado por partes.
 */
import { readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

type RegionAlFinal = { linea: number; contenedor: string; region: string }

const SPACE_Y = /(^|[\s"'`:])-?space-y-/

function nombreDelTag(n: ts.JsxElement | ts.JsxSelfClosingElement): string {
  return (ts.isJsxElement(n) ? n.openingElement.tagName : n.tagName).getText()
}

function aperturaDe(n: ts.JsxElement | ts.JsxSelfClosingElement): ts.JsxOpeningElement | ts.JsxSelfClosingElement {
  return ts.isJsxElement(n) ? n.openingElement : n
}

function textoDelClassName(n: ts.JsxElement | ts.JsxSelfClosingElement): string {
  for (const a of aperturaDe(n).attributes.properties) {
    if (ts.isJsxAttribute(a) && (a.name.getText() === 'className' || a.name.getText() === 'class') && a.initializer) return a.initializer.getText()
  }
  return ''
}

/** ¿Es una región que puede quedar vacía y es absoluta? `<Anuncio />` o una etiqueta con `empty:sr-only`. */
function esRegionAbsoluta(n: ts.JsxElement | ts.JsxSelfClosingElement): boolean {
  return nombreDelTag(n) === 'Anuncio' || /empty:sr-only/.test(textoDelClassName(n))
}

type ElementoJsx = ts.JsxElement | ts.JsxSelfClosingElement

/** Los elementos que pueden ser el último hijo si el hijo es esta expresión: ella misma, el lado derecho de `&&`, las ramas de `?:`. */
function candidatos(e: ts.Expression): ElementoJsx[] {
  if (ts.isParenthesizedExpression(e)) return candidatos(e.expression)
  if (ts.isJsxElement(e) || ts.isJsxSelfClosingElement(e)) return [e]
  if (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) return candidatos(e.right)
  if (ts.isConditionalExpression(e)) return [...candidatos(e.whenTrue), ...candidatos(e.whenFalse)]
  return []
}

/** ¿Este hijo puede no dibujar nada? `{c && <…/>}` o `{c ? <…/> : null}`: sin él, el hijo de antes pasa a ser el último. */
function puedeNoDibujar(h: ts.JsxChild): boolean {
  if (!ts.isJsxExpression(h) || !h.expression) return false
  let e: ts.Expression = h.expression
  while (ts.isParenthesizedExpression(e)) e = e.expression
  if (ts.isBinaryExpression(e)) return e.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
  if (ts.isConditionalExpression(e)) {
    const vacia = (x: ts.Expression) => x.kind === ts.SyntaxKind.NullKeyword || x.getText() === 'undefined' || x.kind === ts.SyntaxKind.FalseKeyword
    return vacia(e.whenTrue) || vacia(e.whenFalse)
  }
  return false
}

/**
 * Los hijos que pueden quedar últimos: el último y, hacia atrás, los que le siguen mientras lo de después pueda no dibujar nada
 * (LS118a2: el `<Anuncio>` iba antes de un `{mensaje && <p aria-hidden>}` y, sin mensaje, quedaba último).
 */
function hijosQuePuedenQuedarUltimos(n: ts.JsxElement): ElementoJsx[] {
  const hijos = n.children.filter((h) => {
    if (ts.isJsxText(h)) return h.text.trim() !== ''
    if (ts.isJsxExpression(h)) return !!h.expression // `{/* comentario */}` no es un hijo
    return true
  })
  const salida: ElementoJsx[] = []
  for (let i = hijos.length - 1; i >= 0; i--) {
    const h = hijos[i]
    const propios: ElementoJsx[] = ts.isJsxElement(h) || ts.isJsxSelfClosingElement(h) ? [h] : ts.isJsxExpression(h) && h.expression ? candidatos(h.expression) : []
    // Lo que va antes de un hijo que puede faltar solo cuenta si es `<Anuncio>`, que es absoluto siempre. Una etiqueta con
    // `empty:sr-only` solo es absoluta mientras está vacía y suele convivir con un hijo que aparece cuando ella se llena
    // (trabajo-practico.tsx): ahí nunca quedan los dos a la vez y no hay margen de más.
    salida.push(...propios.filter((r) => i === hijos.length - 1 || nombreDelTag(r) === 'Anuncio'))
    if (!puedeNoDibujar(h)) break
  }
  return salida
}

/** Los contenedores con `space-y-*` cuyo último hijo es una región vacía y absoluta. */
function regionesAlFinalDeUnSpaceY(fuente: string): RegionAlFinal[] {
  const sf = ts.createSourceFile('a.tsx', fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const halladas: RegionAlFinal[] = []
  const visitar = (n: ts.Node) => {
    if (ts.isJsxElement(n) && SPACE_Y.test(textoDelClassName(n))) {
      for (const r of hijosQuePuedenQuedarUltimos(n)) {
        if (esRegionAbsoluta(r)) {
          halladas.push({
            linea: sf.getLineAndCharacterOfPosition(r.getStart()).line + 1,
            contenedor: n.openingElement.getText().replace(/\s+/g, ' '),
            region: aperturaDe(r).getText().replace(/\s+/g, ' '),
          })
        }
      }
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return halladas
}

describe('el detector de una región vacía como último hijo de un `space-y`', () => {
  const a = (cuerpo: string) => regionesAlFinalDeUnSpaceY(`export function X() {\n${cuerpo}\n}`)

  it('marca <Anuncio> como último hijo directo', () => {
    expect(a('return <div className="space-y-3"><p>a</p><Anuncio texto={t} /></div>')).toHaveLength(1)
  })

  it('marca una etiqueta con `empty:sr-only` como último hijo', () => {
    expect(a('return <div className="mt-2 space-y-2"><p>a</p><p role="status" className="nota empty:sr-only">{t}</p></div>')).toHaveLength(1)
  })

  it('marca la región que cuelga de un `&&` o de un ternario al final', () => {
    expect(a('return <div className="space-y-3"><p>a</p>{c && <Anuncio texto={t} />}</div>')).toHaveLength(1)
    expect(a('return <div className="space-y-3"><p>a</p>{c ? <p>b</p> : <Anuncio texto={t} />}</div>')).toHaveLength(1)
  })

  it('ignora el espacio en blanco y los comentarios después de la región', () => {
    expect(a('return (\n<div className={cn(\'space-y-4\', x)}>\n<p>a</p>\n<Anuncio texto={t} />\n{/* fin */}\n</div>\n)')).toHaveLength(1)
  })

  it('informa la línea, el contenedor y la región', () => {
    const r = regionesAlFinalDeUnSpaceY('const X = () => (\n<div className="space-y-2">\n<p>a</p>\n<Anuncio texto={t} />\n</div>)')
    expect(r).toEqual([{ linea: 4, contenedor: '<div className="space-y-2">', region: '<Anuncio texto={t} />' }])
  })

  it('marca la región que queda última cuando lo que le sigue puede no dibujar nada (LS118a2)', () => {
    expect(a('return <div className="space-y-2"><p>a</p><Anuncio texto={m} />{m && <p aria-hidden="true">{m}</p>}</div>')).toHaveLength(1)
    expect(a('return <div className="space-y-2"><p>a</p><Anuncio texto={m} />{m ? <p>{m}</p> : null}</div>')).toHaveLength(1)
  })

  it('no marca la región si lo que le sigue siempre dibuja', () => {
    expect(a('return <div className="space-y-2"><p>a</p><Anuncio texto={m} /><p>fin</p></div>')).toEqual([])
    expect(a('return <div className="space-y-2"><Anuncio texto={m} />{c ? <p>x</p> : <p>y</p>}</div>')).toEqual([])
  })

  it('una etiqueta con `empty:sr-only` seguida de algo condicional no se marca (límite documentado: se llena cuando el otro falta)', () => {
    expect(a('return <div className="space-y-2"><p>a</p><div role="status" className="empty:sr-only">{c && <p>x</p>}</div>{!c && <p>b</p>}</div>')).toEqual([])
  })

  it('deja pasar la región como primer hijo (el arreglo pedido)', () => {
    expect(a('return <div className="space-y-3"><Anuncio texto={t} /><p>a</p><p>b</p></div>')).toEqual([])
  })

  it('deja pasar un contenedor `flex flex-col gap-*` aunque la región vaya al final', () => {
    expect(a('return <div className="flex flex-col gap-3"><p>a</p><Anuncio texto={t} /></div>')).toEqual([])
  })

  it('deja pasar un último hijo que no es una región, y una región con otra cosa después', () => {
    expect(a('return <div className="space-y-3"><Anuncio texto={t} /><p>a</p></div>')).toEqual([])
    expect(a('return <div className="space-y-3"><p>a</p><p role="status" className="nota">{t}</p></div>')).toEqual([])
  })

  it('límites documentados: `cn(...)`, plantilla y `space-y` condicional se leen; una variable o un texto armado por partes no', () => {
    const r = (cn: string) => a(`return <div className=${cn}><p>a</p><Anuncio texto={t} /></div>`)
    expect(r("{cn('space-y-4', x)}")).toHaveLength(1)
    expect(r('{`space-y-4 ${x}`}')).toHaveLength(1)
    expect(r("{cond && 'space-y-4'}")).toHaveLength(1)
    expect(r('{base}')).toHaveLength(0)
    expect(r("{'space-' + 'y-4'}")).toHaveLength(0)
  })

  it('no confunde `space-y` con otras clases ni con `space-x`', () => {
    expect(a('return <div className="space-x-3"><p>a</p><Anuncio texto={t} /></div>')).toEqual([])
    expect(a('return <div className="no-space-yes"><p>a</p><Anuncio texto={t} /></div>')).toEqual([])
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

describe('LS135 · una región vacía y absoluta no cierra un `space-y`', () => {
  const RAIZ = join(__dirname, '..')
  const archivos = ['app', 'components']
    .flatMap((carpeta) => archivosTsx(join(RAIZ, carpeta)))
    .map((ruta) => relative(RAIZ, ruta).replace(/\\/g, '/'))
    .filter((ruta) => !ruta.startsWith('components/ui/'))

  it('se están leyendo los archivos (no pasa en vacío)', () => {
    expect(archivos.length).toBeGreaterThan(100)
    expect(archivos).toContain('components/sistema/anuncio.tsx')
  })

  it('ningún contenedor con `space-y-*` termina en una región vacía', () => {
    const sitios = archivos.flatMap((ruta) =>
      regionesAlFinalDeUnSpaceY(leerFuente(join(RAIZ, ruta), 'utf8')).map((r) => `${ruta}:${r.linea}  ${r.region.slice(0, 80)}  en  ${r.contenedor.slice(0, 80)}`),
    )
    expect(
      sitios,
      'Una región `sr-only` (<Anuncio /> o `empty:sr-only`) como último hijo de un `space-y-*` deja un margen de más al pie: pasá la región a primer hijo o el contenedor a `flex flex-col gap-*`:\n' +
        sitios.join('\n'),
    ).toEqual([])
  })
})
