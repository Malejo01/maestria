/**
 * LS431 · Analizador de estabilidad visual: todo contenido que se baja (imagen, video, iframe) reserva su lugar antes de llegar.
 * Motivos:
 *  - `imagen-sin-tamano`: `<img>` o `<Image>` sin `width` y `height`, y sin `fill`.
 *  - `fill-sin-caja`: `<Image fill>` cuyo contenedor directo no reserva proporción ni alto (`aspect-*`, `h-*`, `size-*`, `min-h-*`).
 *  - `medio-sin-caja`: `<video>` o `<iframe>` sin `width`/`height` y cuyo contenedor directo no reserva proporción ni alto.
 *  - `priority-y-lazy`: `<Image priority loading="lazy">` se contradice.
 */
import ts from 'typescript'

export type MotivoCLS = 'imagen-sin-tamano' | 'fill-sin-caja' | 'medio-sin-caja' | 'priority-y-lazy'
export interface HallazgoCLS {
  motivo: MotivoCLS
  linea: number
  etiqueta: string
}

const RESERVA = /(?:^|[\s"'`:])(?:aspect-|h-|size-|min-h-|max-h-)/

function atributos(el: ts.JsxOpeningLikeElement) {
  const m = new Map<string, ts.JsxAttribute>()
  for (const a of el.attributes.properties) if (ts.isJsxAttribute(a)) m.set(a.name.getText(), a)
  return m
}

function textoDeClase(el: ts.JsxOpeningLikeElement): string {
  return atributos(el).get('className')?.initializer?.getText() ?? ''
}

function padreJsx(nodo: ts.Node): ts.JsxOpeningLikeElement | null {
  for (let p: ts.Node | undefined = nodo.parent; p; p = p.parent) {
    if (ts.isJsxElement(p)) return p.openingElement
    if (ts.isJsxFragment(p)) return null
  }
  return null
}

export function analizarEspacioReservado(texto: string, archivo = 'x.tsx'): HallazgoCLS[] {
  const sf = ts.createSourceFile(archivo, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const salida: HallazgoCLS[] = []
  const visitar = (n: ts.Node) => {
    if (ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) {
      const etiqueta = n.tagName.getText()
      if (['img', 'Image', 'video', 'iframe'].includes(etiqueta)) {
        const at = atributos(n)
        const linea = sf.getLineAndCharacterOfPosition(n.getStart()).line + 1
        const conTamano = at.has('width') && at.has('height')
        const padre = padreJsx(ts.isJsxOpeningElement(n) ? n.parent : n)
        const cajaReservada = !!padre && RESERVA.test(textoDeClase(padre))
        if (etiqueta === 'img' || etiqueta === 'Image') {
          if (at.has('fill')) {
            if (!cajaReservada) salida.push({ motivo: 'fill-sin-caja', linea, etiqueta })
          } else if (!conTamano) salida.push({ motivo: 'imagen-sin-tamano', linea, etiqueta })
          if (etiqueta === 'Image' && at.has('priority') && /lazy/.test(at.get('loading')?.initializer?.getText() ?? '')) {
            salida.push({ motivo: 'priority-y-lazy', linea, etiqueta })
          }
        } else if (!conTamano && !cajaReservada && !RESERVA.test(textoDeClase(n))) {
          salida.push({ motivo: 'medio-sin-caja', linea, etiqueta })
        }
      }
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return salida
}
