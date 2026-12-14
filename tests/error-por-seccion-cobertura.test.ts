/**
 * LS475 · Cada sección del marco tiene su `error.tsx` (o lo hereda de una carpeta de arriba), la app entera tiene `global-error.tsx`,
 * y ninguna pantalla de error muestra `error.message`, `error.stack` ni el digest. Con el compilador de TypeScript.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import ts from 'typescript'

const RAIZ = join(__dirname, '..')
const APP = join(RAIZ, 'app')

function recorrer(dir: string, nombre: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const ruta = join(dir, n)
    if (statSync(ruta).isDirectory()) recorrer(ruta, nombre, salida)
    else if (n === nombre) salida.push(ruta)
  }
  return salida
}

/** Layouts (salvo la raíz y la API) sin `error.tsx` en su carpeta ni en una de arriba. */
export function layoutsSinError(): string[] {
  const sin: string[] = []
  for (const layout of recorrer(APP, 'layout.tsx')) {
    const dir = dirname(layout)
    if (dir === APP) continue
    let cubierto = false
    for (let d = dir; d.startsWith(APP) && d !== APP; d = dirname(d)) if (existsSync(join(d, 'error.tsx'))) cubierto = true
    if (!cubierto) sin.push(relative(RAIZ, layout).replace(/\\/g, '/'))
  }
  return sin
}

/** Usos de `error.message`, `.stack` o `.digest` dentro del JSX o de un texto armado (no en Sentry). */
export function muestraElError(texto: string): string[] {
  const fuente = ts.createSourceFile('x.tsx', texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const malos: string[] = []
  const visitar = (nodo: ts.Node) => {
    if (ts.isPropertyAccessExpression(nodo) && ['message', 'stack', 'digest'].includes(nodo.name.text) && /^(error|err|e)$/.test(nodo.expression.getText(fuente))) {
      // Solo cuenta lo que se dibuja: dentro de un JSX (expresión o atributo), no en una llamada a Sentry.
      for (let p: ts.Node | undefined = nodo.parent; p; p = p.parent) {
        if (ts.isCallExpression(p) && /Sentry\./.test(p.expression.getText(fuente))) break
        if (ts.isJsxExpression(p) || ts.isJsxElement(p) || ts.isJsxSelfClosingElement(p)) {
          malos.push(`${nodo.getText(fuente)}:${fuente.getLineAndCharacterOfPosition(nodo.getStart(fuente)).line + 1}`)
          break
        }
      }
    }
    ts.forEachChild(nodo, visitar)
  }
  visitar(fuente)
  return malos
}

describe('pantallas de error por sección · LS475', () => {
  it('cada layout tiene un error.tsx en su carpeta o en una de arriba', () => {
    expect(layoutsSinError()).toEqual([])
  })

  it('la app entera tiene global-error.tsx, para cuando revienta el layout raíz', () => {
    expect(existsSync(join(APP, 'global-error.tsx'))).toBe(true)
  })

  it('detecta un error mostrado en pantalla y deja pasar el que va a Sentry', () => {
    expect(muestraElError('const a = <p>{error.message}</p>')).toEqual(['error.message:1'])
    expect(muestraElError('const a = <p title={error.digest}>x</p>')).toEqual(['error.digest:1'])
    expect(muestraElError('function F({ error }) { Sentry.captureException(error, { extra: { m: error.message } }); return <p>x</p> }')).toEqual([])
  })

  it('ningún error.tsx ni PantallaDeError muestra el mensaje, el stack o el digest', () => {
    const rutas = [...recorrer(APP, 'error.tsx'), join(RAIZ, 'components/layout/pantalla-de-error.tsx'), join(APP, 'global-error.tsx')]
    expect(rutas.length).toBeGreaterThan(6)
    const malos: Record<string, string[]> = {}
    for (const r of rutas) {
      const m = muestraElError(readFileSync(r, 'utf8'))
      if (m.length > 0) malos[relative(RAIZ, r).replace(/\\/g, '/')] = m
    }
    expect(malos).toEqual({})
  })

  it('cada error.tsx de una sección usa PantallaDeError (el mismo título, reintento, salida y aviso)', () => {
    for (const r of recorrer(APP, 'error.tsx')) {
      expect(readFileSync(r, 'utf8'), relative(RAIZ, r)).toContain('PantallaDeError')
    }
  })
})
