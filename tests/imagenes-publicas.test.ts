/**
 * LS500 · Lo que pesa lo público (la portada, /profes, /precios, /sign-in, /ayuda): con el compilador de TypeScript, en `app/` y `components/`.
 *  - toda `<Image fill>` de next lleva `sizes`: sin él el navegador baja la versión más grande (el `srcset` por defecto de una imagen `fill` es de
 *    todo el ancho de la pantalla);
 *  - toda `<Image>` con `sizes` lo escribe como texto fijo (una media query y un ancho), no una variable que nadie puede revisar;
 *  - `priority` solo en una imagen que es lo primero que se ve (LCP): hoy ninguna lo es (ver docs/calidad/ls500-peso-de-lo-publico.md), así que
 *    la lista de las que lo llevan es vacía y crece solo con motivo;
 *  - el píxel de Meta y cualquier `<Script>` de next cargan con `afterInteractive` o `lazyOnload`, nunca `beforeInteractive`.
 */
import { readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')

function archivos(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n.startsWith('.')) continue
    const r = join(dir, n)
    if (statSync(r).isDirectory()) archivos(r, salida)
    else if (/\.tsx$/.test(n) && !/\.test\.tsx$/.test(n)) salida.push(r)
  }
  return salida
}

type Uso = { etiqueta: string; linea: number; atributos: Record<string, string | true> }

export function usosDe(texto: string, etiquetas: string[]): Uso[] {
  const f = ts.createSourceFile('x.tsx', texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const salida: Uso[] = []
  const visitar = (n: ts.Node) => {
    if (ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) {
      const nombre = n.tagName.getText(f)
      if (etiquetas.includes(nombre)) {
        const atributos: Record<string, string | true> = {}
        for (const a of n.attributes.properties) {
          if (!ts.isJsxAttribute(a)) continue
          const v = a.initializer
          atributos[a.name.getText(f)] = !v ? true : ts.isStringLiteral(v) ? v.text : v.getText(f)
        }
        salida.push({ etiqueta: nombre, linea: f.getLineAndCharacterOfPosition(n.getStart(f)).line + 1, atributos })
      }
    }
    ts.forEachChild(n, visitar)
  }
  visitar(f)
  return salida
}

const PRIORITY_PERMITIDA: Record<string, string> = {}

describe('el analizador', () => {
  it('lee los atributos de Image y Script', () => {
    const u = usosDe('const a = <Image src={x} fill sizes="100vw" priority />; const b = <Script id="p" strategy="afterInteractive">x</Script>', ['Image', 'Script'])
    expect(u.map((x) => x.etiqueta)).toEqual(['Image', 'Script'])
    expect(u[0].atributos).toMatchObject({ fill: true, sizes: '100vw', priority: true })
    expect(u[1].atributos.strategy).toBe('afterInteractive')
  })
})

describe('LS500 · imágenes y scripts de lo público', () => {
  const imagenes: { rel: string; uso: Uso }[] = []
  const scripts: { rel: string; uso: Uso }[] = []
  for (const carpeta of ['app', 'components']) {
    for (const ruta of archivos(join(RAIZ, carpeta))) {
      const rel = relative(RAIZ, ruta).split(sep).join('/')
      const fuente = leerFuente(ruta)
      if (!/<Image\b|<Script\b/.test(fuente)) continue
      for (const uso of usosDe(fuente, ['Image', 'Script'])) (uso.etiqueta === 'Image' ? imagenes : scripts).push({ rel, uso })
    }
  }

  it('hay imágenes y scripts que revisar', () => {
    expect(imagenes.length).toBeGreaterThanOrEqual(4)
    expect(scripts.length).toBeGreaterThanOrEqual(1)
  })

  it('toda <Image fill> lleva sizes', () => {
    expect(imagenes.filter(({ uso }) => uso.atributos.fill && !uso.atributos.sizes).map(({ rel, uso }) => `${rel}:${uso.linea}`)).toEqual([])
  })

  it('el sizes de cada <Image> es un texto fijo', () => {
    expect(imagenes.filter(({ uso }) => uso.atributos.sizes && typeof uso.atributos.sizes === 'string' && uso.atributos.sizes.startsWith('{')).map(({ rel, uso }) => `${rel}:${uso.linea}`)).toEqual([])
  })

  it('priority solo donde está permitido, con motivo', () => {
    const con = imagenes.filter(({ uso }) => uso.atributos.priority).map(({ rel }) => rel)
    expect(con.filter((r) => !(r in PRIORITY_PERMITIDA))).toEqual([])
    expect(Object.keys(PRIORITY_PERMITIDA).filter((r) => !con.includes(r))).toEqual([])
  })

  it('los <Script> de next no bloquean: afterInteractive o lazyOnload', () => {
    expect(scripts.filter(({ uso }) => !['afterInteractive', 'lazyOnload'].includes(String(uso.atributos.strategy).replace(/^\{?['"]|['"]\}?$/g, ''))).map(({ rel, uso }) => `${rel}:${uso.linea}`)).toEqual([])
  })
})
