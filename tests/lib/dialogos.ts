/**
 * LS451 · Analizador de diálogos con nombre y descripción (lo que `tests/dialogos-con-titulo.test.ts`, LS86, no mira: las capas propias
 * y el `Popover`, que Radix monta con `role="dialog"`, y el botón de cierre). Motivos:
 *  - `capa-sin-nombre`: `role="dialog"`/`"alertdialog"` (o `PopoverContent`) sin `aria-label` ni `aria-labelledby`.
 *  - `capa-sin-descripcion`: lo mismo sin `aria-describedby` (vale `aria-describedby={undefined}` explícito cuando no hay texto que describa).
 *  - `cierre-solo-icono`: `DialogClose`/`AlertDialogCancel`/`PopoverClose`/`SheetClose` con solo un ícono y sin `aria-label`.
 *  - `titulo-vacio`: un `…Title` sin hijos.
 *  - `titulo-oculto`: un `…Title` con `hidden`/`invisible`/`display-none` en vez de `sr-only` (el lector de pantalla tampoco lo lee).
 */
import ts from 'typescript'

export type MotivoDialogo = 'capa-sin-nombre' | 'capa-sin-descripcion' | 'cierre-solo-icono' | 'titulo-vacio' | 'titulo-oculto'
export interface HallazgoDialogo {
  motivo: MotivoDialogo
  linea: number
  etiqueta: string
}

const CIERRES = /^(Dialog|AlertDialog|Popover|Sheet)(Close|Cancel)$/
const TITULOS = /^(Dialog|AlertDialog|Sheet|Drawer)Title$/

const atributo = (el: ts.JsxOpeningLikeElement, nombre: string) =>
  el.attributes.properties.find((a): a is ts.JsxAttribute => ts.isJsxAttribute(a) && a.name.getText() === nombre)

const valorVacio = (a: ts.JsxAttribute): boolean => {
  const i = a.initializer
  if (!i) return true
  if (ts.isStringLiteral(i)) return i.text.trim() === ''
  return false
}

export function analizarDialogos(texto: string, archivo = 'x.tsx'): HallazgoDialogo[] {
  const sf = ts.createSourceFile(archivo, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const salida: HallazgoDialogo[] = []
  const linea = (n: ts.Node) => sf.getLineAndCharacterOfPosition(n.getStart()).line + 1

  const visitar = (n: ts.Node) => {
    const abre = ts.isJsxElement(n) ? n.openingElement : ts.isJsxSelfClosingElement(n) ? n : null
    if (abre) {
      const etiqueta = abre.tagName.getText()
      const rol = atributo(abre, 'role')?.initializer?.getText() ?? ''
      const esCapa = /^["']?(alert)?dialog["']?$/.test(rol.replace(/[{}]/g, '').trim()) || etiqueta === 'PopoverContent'
      if (esCapa) {
        const etiquetaA = atributo(abre, 'aria-label')
        const nombre = (etiquetaA && !valorVacio(etiquetaA)) || atributo(abre, 'aria-labelledby')
        if (!nombre) salida.push({ motivo: 'capa-sin-nombre', linea: linea(abre), etiqueta })
        if (!atributo(abre, 'aria-describedby')) salida.push({ motivo: 'capa-sin-descripcion', linea: linea(abre), etiqueta })
      }
      if (CIERRES.test(etiqueta)) {
        const conNombre = atributo(abre, 'aria-label') || atributo(abre, 'aria-labelledby')
        let conTexto = false
        if (ts.isJsxElement(n)) {
          for (const h of n.children) {
            if (ts.isJsxText(h) && h.text.trim()) conTexto = true
            else if (ts.isJsxExpression(h) && h.expression) conTexto = true
            else if (ts.isJsxElement(h) && /sr-only/.test(h.openingElement.getText())) conTexto = true
            // Con `asChild` el cierre es su hijo: vale si ese hijo tiene texto (p. ej. <AlertDialogCancel asChild><Boton>{texto}</Boton>).
            else if (ts.isJsxElement(h) && atributo(abre, 'asChild') && h.children.some((c) => (ts.isJsxText(c) && c.text.trim()) || (ts.isJsxExpression(c) && c.expression))) conTexto = true
          }
        }
        if (!conNombre && !conTexto) salida.push({ motivo: 'cierre-solo-icono', linea: linea(abre), etiqueta })
      }
      if (TITULOS.test(etiqueta)) {
        if (ts.isJsxSelfClosingElement(n) || (ts.isJsxElement(n) && n.children.every((h) => ts.isJsxText(h) && !h.text.trim()))) {
          salida.push({ motivo: 'titulo-vacio', linea: linea(abre), etiqueta })
        }
        const clase = atributo(abre, 'className')?.initializer?.getText() ?? ''
        if (/(?:^|[\s"'`:])(hidden|invisible)(?=[\s"'`])/.test(clase) && !/sr-only/.test(clase)) salida.push({ motivo: 'titulo-oculto', linea: linea(abre), etiqueta })
      }
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return salida
}
