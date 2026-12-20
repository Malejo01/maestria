/**
 * LS459 · Lo que muestra un dato con una forma (barras, anillos, SVG) tiene una alternativa de texto (WCAG 1.1.1) y no depende
 * del color (1.4.1). Con el compilador de TypeScript, sobre el JSX real:
 *  - cada `<svg>` es decorativo (`aria-hidden`, propio o de un ancestro) o lleva `role="img"` con `aria-label`;
 *  - cada `<progress>`, `<Progress>` y `role="progressbar"|"meter"` lleva `aria-label` o `aria-labelledby` (o es decorativo);
 *  - cada elemento con `style` de ancho o alto en `%` (una barra) es decorativo (el valor está escrito al lado) o está dentro de
 *    un `role="meter"`, `"progressbar"` o `"img"` con nombre.
 */
import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import ts from 'typescript'
import { leerFuente, veredictos } from './lib/fuente'

const RAIZ = join(__dirname, '..')
/** Filtro previo: sin un svg, un progress, un meter o un style no hay gráfico que mirar. */
const PISTAS = /svg|progress|meter|style/i
const yaBien = veredictos('graficos', __filename)

function archivos(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre.startsWith('.')) continue
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) archivos(ruta, salida)
    else if (/\.tsx$/.test(nombre) && !/\.(test|spec)\.tsx$/.test(nombre)) salida.push(ruta)
  }
  return salida
}

/** Gráficos sin alternativa de texto en un archivo: «tipo:línea». */
export function graficosSinTexto(texto: string, nombre = 'x.tsx'): string[] {
  const fuente = ts.createSourceFile(nombre, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const faltan: string[] = []
  const abre = (n: ts.Node): ts.JsxOpeningLikeElement | null => (ts.isJsxElement(n) ? n.openingElement : ts.isJsxSelfClosingElement(n) ? n : null)
  const atributos = (a: ts.JsxOpeningLikeElement) => a.attributes.properties.filter(ts.isJsxAttribute)
  const tiene = (a: ts.JsxOpeningLikeElement, ...nombres: string[]) => atributos(a).some((x) => nombres.includes(x.name.getText(fuente)))
  const valor = (a: ts.JsxOpeningLikeElement, nombre: string) => {
    const at = atributos(a).find((x) => x.name.getText(fuente) === nombre)
    return at?.initializer && ts.isStringLiteral(at.initializer) ? at.initializer.text : at ? '{}' : null
  }
  const conSpread = (a: ts.JsxOpeningLikeElement) => a.attributes.properties.some(ts.isJsxSpreadAttribute)
  const oculto = (a: ts.JsxOpeningLikeElement) => tiene(a, 'aria-hidden')
  const conNombre = (a: ts.JsxOpeningLikeElement) => tiene(a, 'aria-label', 'aria-labelledby') || conSpread(a)

  const linea = (n: ts.Node) => fuente.getLineAndCharacterOfPosition(n.getStart(fuente)).line + 1
  const ancestro = (n: ts.Node, cumple: (a: ts.JsxOpeningLikeElement) => boolean) => {
    for (let p: ts.Node | undefined = n.parent; p; p = p.parent) {
      const a = abre(p)
      if (a && cumple(a)) return true
    }
    return false
  }
  const esBarra = (a: ts.JsxOpeningLikeElement) => {
    const estilo = atributos(a).find((x) => x.name.getText(fuente) === 'style')
    if (!estilo) return false
    const t = estilo.getText(fuente)
    return /(width|height)\s*:/.test(t) && /%/.test(t)
  }
  const animadaConProgreso = (a: ts.JsxOpeningLikeElement) => {
    const anim = atributos(a).find((x) => x.name.getText(fuente) === 'animate')
    return !!anim && /(width|height)\s*:/.test(anim.getText(fuente)) && /%/.test(anim.getText(fuente))
  }

  const visitar = (nodo: ts.Node) => {
    const a = abre(nodo)
    if (a) {
      const etiqueta = a.tagName.getText(fuente)
      const rol = valor(a, 'role')
      const decorativo = oculto(a) || ancestro(nodo, oculto)
      if (etiqueta === 'svg' && !decorativo && !(rol === 'img' && conNombre(a)) && !conSpread(a)) faltan.push(`svg:${linea(nodo)}`)
      const esProgreso = etiqueta === 'progress' || etiqueta === 'Progress' || rol === 'progressbar' || rol === 'meter'
      if (esProgreso && !decorativo && !conNombre(a)) faltan.push(`${etiqueta}:${linea(nodo)}`)
      if ((esBarra(a) || animadaConProgreso(a)) && !decorativo && !ancestro(nodo, (x) => ['progressbar', 'meter', 'img'].includes(valor(x, 'role') ?? '') && conNombre(x))) {
        faltan.push(`barra:${linea(nodo)}`)
      }
    }
    ts.forEachChild(nodo, visitar)
  }
  visitar(fuente)
  return faltan
}

/** Archivos con un SVG que va dentro de un `aria-hidden` que dibuja otro componente del mismo archivo, con el motivo. */
const EXCEPCIONES: Record<string, { faltan: string[]; motivo: string }> = {
  'components/sistema/distintivo-plan.tsx': {
    faltan: ['svg:50', 'svg:70'],
    motivo: 'Birrete y Reloj son decorativos: se dibujan siempre dentro de un <span aria-hidden> de DistintivoPlan (el estado lo dice el aria-label del avatar).',
  },
}

describe('gráficos con alternativa de texto · LS459', () => {
  it('detecta un SVG, una barra de progreso o un ancho en % sin alternativa', () => {
    expect(graficosSinTexto('const a = <svg viewBox="0 0 1 1" />')).toEqual(['svg:1'])
    expect(graficosSinTexto('const a = <svg aria-hidden="true" />')).toEqual([])
    expect(graficosSinTexto('const a = <svg role="img" aria-label="Gráfico" />')).toEqual([])
    expect(graficosSinTexto('const a = <div role="progressbar" aria-valuenow={3} />')).toEqual(['div:1'])
    expect(graficosSinTexto('const a = <div role="meter" aria-label="x" />')).toEqual([])
    expect(graficosSinTexto('const a = <Progress value={3} />')).toEqual(['Progress:1'])
    expect(graficosSinTexto('const a = <div style={{ width: `${p}%` }} />')).toEqual(['barra:1'])
    expect(graficosSinTexto('const a = <div aria-hidden="true"><div style={{ width: `${p}%` }} /></div>')).toEqual([])
    expect(graficosSinTexto('const a = <div role="meter" aria-label="x"><div style={{ width: `${p}%` }} /></div>')).toEqual([])
  })

  it('todo gráfico de app/ y components/ tiene su alternativa de texto', () => {
    const sin: Record<string, string[]> = {}
    for (const carpeta of ['app', 'components']) {
      for (const ruta of archivos(join(RAIZ, carpeta))) {
        const rel = relative(RAIZ, ruta).replace(/\\/g, '/')
        if (rel.startsWith('components/ui/') || rel.startsWith('app/icono-pwa/')) continue // el ícono de la app es una imagen generada, no se dibuja en la pantalla
        const firma = yaBien.medir(rel) // antes de leer
        if (yaBien.pasoYa(rel, firma)) continue
        const texto = leerFuente(ruta)
        const faltan = PISTAS.test(texto) ? graficosSinTexto(texto, rel) : []
        const permitidos = EXCEPCIONES[rel]?.faltan ?? []
        const reales = faltan.filter((f) => !permitidos.includes(f))
        if (reales.length > 0) sin[rel] = reales
        else if (faltan.length === 0) yaBien.anotar(rel, firma)
      }
    }
    expect(sin).toEqual({})
  })

  it('cada excepción sigue haciendo falta', () => {
    for (const [rel, { faltan, motivo }] of Object.entries(EXCEPCIONES)) {
      expect(graficosSinTexto(leerFuente(join(RAIZ, rel)), rel), rel).toEqual(faltan)
      expect(motivo.length).toBeGreaterThan(10)
    }
  })
})
