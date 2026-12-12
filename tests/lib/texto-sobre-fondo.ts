/**
 * LS370 · Detector léxico: líneas donde un texto de cierto color (`textoRe`) cae dentro de un elemento con un fondo de cierto
 * tipo (`fondoRe`). Mismo enfoque que `tests/contraste-sobre-fondos-de-estado.test.ts` (que lo hace sólo para `text-texto-suave`):
 * cubre el mismo `className`, los hijos del elemento con el fondo (las líneas más indentadas que su apertura) y las cadenas de un
 * `cn()`, un ternario o un mapa; no cuenta variantes (`hover:bg-…`); un hijo con su propia tarjeta o un portal no hereda el fondo.
 */
const sangria = (linea: string) => (linea.match(/^\s*/) as RegExpMatchArray)[0].length

/** Líneas donde empieza un subárbol que NO hereda el fondo: lleva el suyo (tarjeta blanca) o se dibuja aparte (portal). */
const REINICIA = /(?<![:\w-])bg-(?:superficie-tarjeta|superficie-base|card)\b|<(?:Dialog|AlertDialog|Popover|DropdownMenu|Tooltip|Sheet)[A-Za-z]*\b/

function aperturaDe(lineas: string[], i: number): number {
  for (let k = i; k >= 0 && k >= i - 12; k--) if (/^\s*<[A-Za-z]/.test(lineas[k])) return k
  return i
}

const cadenas = (linea: string): string[] => linea.match(/'[^']*'|"[^"]*"|`[^`]*`/g) ?? [linea]

export function textoSobreFondo(codigo: string, fondoRe: RegExp, textoRe: RegExp): number[] {
  const lineas = codigo.split(/\r?\n/)
  const halladas = new Set<number>()
  lineas.forEach((linea, i) => {
    if (!fondoRe.test(linea)) return
    if (cadenas(linea).some((c) => fondoRe.test(c) && textoRe.test(c))) halladas.add(i + 1)
    if (!/className/.test(linea)) return
    const base = sangria(lineas[aperturaDe(lineas, i)])
    let saltarHasta: number | null = null
    for (let j = i + 1; j < lineas.length; j++) {
      if (lineas[j].trim() === '') continue
      if (/^\s*>/.test(lineas[j])) continue
      if (sangria(lineas[j]) <= base) break
      if (saltarHasta !== null) {
        if (sangria(lineas[j]) > saltarHasta) continue
        saltarHasta = null
      }
      if (REINICIA.test(lineas[j])) {
        saltarHasta = sangria(lineas[aperturaDe(lineas, j)])
        continue
      }
      if (textoRe.test(lineas[j])) halladas.add(j + 1)
    }
  })
  return [...halladas].sort((a, b) => a - b)
}
