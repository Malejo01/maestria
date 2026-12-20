/**
 * LS441 · Las fechas y horas que ve una persona se arman en `lib/fecha-ar.ts` (es-AR y hora de Argentina). El servidor de Vercel
 * corre en UTC: un `toLocaleDateString` suelto dice un día distinto según dónde se dibuja y React avisa al hidratar.
 * Con el compilador de TypeScript: fuera de ese módulo no hay `toLocaleDateString`, `toLocaleTimeString`, `Intl.DateTimeFormat`,
 * `Intl.RelativeTimeFormat` ni `toLocaleString` con opciones de fecha u hora.
 */
import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import ts from 'typescript'
import { leerFuente, veredictos } from './lib/fuente'

const RAIZ = join(__dirname, '..')
const CENTRAL = 'lib/fecha-ar.ts'
/** Filtro previo: sin esto en el texto no hay nada que mirar y no se arma el AST. */
const PISTAS = /toLocale|Intl\./
const yaBien = veredictos('fechas', __filename)
const OPCIONES_DE_FECHA = new Set(['dateStyle', 'timeStyle', 'day', 'month', 'year', 'hour', 'minute', 'second', 'weekday', 'hour12', 'hourCycle'])

function archivos(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre.startsWith('.')) continue
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) archivos(ruta, salida)
    else if (/\.tsx?$/.test(nombre) && !/\.(test|spec)\.tsx?$/.test(nombre)) salida.push(ruta)
  }
  return salida
}

/** Los usos de formato de fecha u hora de un archivo: «nombre:línea». */
export function formatosDeFechaSueltos(texto: string, nombre = 'x.ts'): string[] {
  const fuente = ts.createSourceFile(nombre, texto, ts.ScriptTarget.Latest, true, nombre.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const sueltos: string[] = []
  const linea = (n: ts.Node) => fuente.getLineAndCharacterOfPosition(n.getStart(fuente)).line + 1
  const visitar = (nodo: ts.Node) => {
    if (ts.isCallExpression(nodo) && ts.isPropertyAccessExpression(nodo.expression)) {
      const metodo = nodo.expression.name.text
      if (metodo === 'toLocaleDateString' || metodo === 'toLocaleTimeString') sueltos.push(`${metodo}:${linea(nodo)}`)
      if (metodo === 'toLocaleString') {
        const opciones = nodo.arguments[1]
        if (opciones && ts.isObjectLiteralExpression(opciones)) {
          const claves = opciones.properties.map((p) => (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p) ? p.name.getText(fuente) : ''))
          if (claves.some((c) => OPCIONES_DE_FECHA.has(c))) sueltos.push(`toLocaleString(fecha):${linea(nodo)}`)
        }
      }
    }
    if ((ts.isNewExpression(nodo) || ts.isCallExpression(nodo)) && /^Intl\.(DateTimeFormat|RelativeTimeFormat)$/.test(nodo.expression.getText(fuente))) {
      sueltos.push(`${nodo.expression.getText(fuente)}:${linea(nodo)}`)
    }
    ts.forEachChild(nodo, visitar)
  }
  visitar(fuente)
  return sueltos
}

describe('fechas y horas en un solo lugar · LS441', () => {
  it('detecta los formatos sueltos y deja pasar los números', () => {
    expect(formatosDeFechaSueltos("const a = d.toLocaleDateString('es-AR')")).toEqual(['toLocaleDateString:1'])
    expect(formatosDeFechaSueltos("const a = d.toLocaleTimeString('es-AR')")).toEqual(['toLocaleTimeString:1'])
    expect(formatosDeFechaSueltos("const a = d.toLocaleString('es-AR', { dateStyle: 'short' })")).toEqual(['toLocaleString(fecha):1'])
    expect(formatosDeFechaSueltos("const a = new Intl.DateTimeFormat('es-AR')")).toEqual(['Intl.DateTimeFormat:1'])
    expect(formatosDeFechaSueltos("const a = n.toLocaleString('es-AR', { maximumFractionDigits: 0 })")).toEqual([])
    expect(formatosDeFechaSueltos("const a = n.toLocaleString('es-AR')")).toEqual([])
  })

  it('el filtro previo no esconde nada: todo lo que detecta el AST tiene una pista en el texto', () => {
    for (const malo of ["d.toLocaleDateString('es-AR')", "d.toLocaleTimeString()", "n.toLocaleString('es-AR', { month: 'long' })", 'new Intl.DateTimeFormat()', 'new Intl.RelativeTimeFormat()']) {
      expect(formatosDeFechaSueltos(malo)).not.toEqual([])
      expect(PISTAS.test(malo), malo).toBe(true)
    }
  })

  it('fuera de lib/fecha-ar.ts no hay formatos de fecha u hora sueltos', () => {
    const sueltos: Record<string, string[]> = {}
    for (const carpeta of ['app', 'components', 'lib', 'hooks']) {
      for (const ruta of archivos(join(RAIZ, carpeta))) {
        const rel = relative(RAIZ, ruta).replace(/\\/g, '/')
        if (rel === CENTRAL) continue
        const firma = yaBien.medir(rel) // antes de leer
        if (yaBien.pasoYa(rel, firma)) continue
        const texto = leerFuente(ruta)
        const encontrados = PISTAS.test(texto) ? formatosDeFechaSueltos(texto, rel) : []
        if (encontrados.length > 0) sueltos[rel] = encontrados
        else yaBien.anotar(rel, firma)
      }
    }
    expect(sueltos).toEqual({})
  })
})
