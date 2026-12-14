/**
 * LS436 · Analizador de lo que se imprime. Motivos:
 *  - `titulo-solo-al-pie`: `h1`-`h3` sin `break-after-avoid` (un título podía quedar solo al pie de la hoja).
 *  - `tabla-sin-encabezado-repetido`: `<thead>` sin `table-header-group` (la tabla que sigue en otra hoja pierde su encabezado).
 *  - `fila-que-se-parte`: `<tr>` del cuerpo sin `break-inside-avoid`.
 *  - `enlace-en-papel`: `Link`/`a` que no está dentro de algo con `print:hidden` y no muestra su URL (`print:after:content-[attr(href)]`).
 *  - `letra-chica-en-tabla`: tabla, fila o celda en `nota` (12,5 px = 9,4 pt: chica para leer en papel; la tabla usa `cuerpo-s`, 14 px).
 * `ignorar`: nombres de funciones cuyo contenido es de pantalla y no hoja (p. ej. el cargador previo a imprimir).
 */
import ts from 'typescript'

export type MotivoPapel = 'titulo-solo-al-pie' | 'tabla-sin-encabezado-repetido' | 'fila-que-se-parte' | 'enlace-en-papel' | 'letra-chica-en-tabla'
export interface HallazgoPapel {
  motivo: MotivoPapel
  linea: number
  etiqueta: string
}

const clase = (el: ts.JsxOpeningLikeElement): string => {
  for (const a of el.attributes.properties) if (ts.isJsxAttribute(a) && a.name.getText() === 'className') return a.initializer?.getText() ?? ''
  return ''
}

export function analizarPapel(texto: string, archivo = 'x.tsx', ignorar: string[] = []): HallazgoPapel[] {
  const sf = ts.createSourceFile(archivo, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const salida: HallazgoPapel[] = []
  const oculto = (n: ts.Node): boolean => {
    for (let p: ts.Node | undefined = n.parent; p; p = p.parent) {
      if (ts.isJsxElement(p) && /print:hidden/.test(clase(p.openingElement))) return true
      if (ts.isFunctionDeclaration(p) && p.name && ignorar.includes(p.name.text)) return true
    }
    return false
  }
  const visitar = (n: ts.Node) => {
    if (ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) {
      const etiqueta = n.tagName.getText()
      const c = clase(n)
      const linea = sf.getLineAndCharacterOfPosition(n.getStart()).line + 1
      const ignorado = oculto(n)
      const marcar = (motivo: MotivoPapel) => salida.push({ motivo, linea, etiqueta })
      if (!ignorado) {
        if (/^h[1-3]$/.test(etiqueta) && !/break-after-avoid/.test(c)) marcar('titulo-solo-al-pie')
        if (etiqueta === 'thead' && !/table-header-group/.test(c)) marcar('tabla-sin-encabezado-repetido')
        if (etiqueta === 'tr' && !/break-inside-avoid/.test(c) && ts.isJsxElement(n.parent) && !(n.parent.parent && ts.isJsxElement(n.parent.parent) && n.parent.parent.openingElement.tagName.getText() === 'thead')) marcar('fila-que-se-parte')
        if ((etiqueta === 'Link' || etiqueta === 'a') && !/print:after:content-\[attr\(href\)\]/.test(c)) marcar('enlace-en-papel')
        if (['table', 'tr', 'td', 'th'].includes(etiqueta) && /(?:^|[\s"'`])nota(?=[\s"'`])/.test(c)) marcar('letra-chica-en-tabla')
      }
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return salida
}
