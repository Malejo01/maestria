/**
 * LS1: el modelo escribe LaTeX dentro de strings JSON con UNA barra (`\sqrt`,
 * `\left`, `\geq`...). Dos daños distintos:
 *  - barra que no forma un escape JSON (`\s`, `\l`, `\g`, `\c`...): el parser
 *    tira "Bad escaped character" y se cae el lote entero;
 *  - barra que SÍ forma un escape válido (`\frac` -> form feed + "rac",
 *    `\times` -> tab + "imes", `\neq`, `\beta`, `\rho`...): parsea y cambia el
 *    texto en silencio.
 *
 * `escaparBarrasDeLatex` arregla el texto ANTES del `JSON.parse`, recorriendo
 * carácter a carácter (una regex no sabe si una barra ya venía duplicada).
 * `restaurarLatexCorrompido` arregla DESPUÉS del parse lo que ya llegó
 * corrompido (camino de `generateObject`, donde el SDK parsea sin pasar por
 * acá si el JSON era válido).
 *
 * Sin regex con "borde de palabra" literal: los escapes se arman con
 * `String.fromCharCode` para no meter bytes de control en el fuente.
 */

/** Comandos LaTeX cuya inicial (b f t n r) coincide con un escape JSON válido. */
const COMANDOS_LATEX = new Set([
  // \b
  'beta', 'binom', 'bar', 'begin', 'big', 'bigl', 'bigr', 'bigg', 'biggl', 'biggr',
  'bigcup', 'bigcap', 'bullet', 'bot', 'because', 'bmod', 'bf', 'bm', 'boldsymbol',
  'backslash', 'bowtie', 'breve', 'boxed',
  // \f
  'frac', 'forall', 'flat', 'frown', 'fbox', 'footnotesize', 'fallingdotseq',
  // \t
  'tfrac', 'times', 'text', 'textbf', 'textit', 'textrm', 'theta', 'tau', 'tan', 'tanh',
  'tilde', 'to', 'top', 'triangle', 'therefore', 'tag', 'thinspace', 'texttt',
  // \n
  'neq', 'ne', 'nu', 'nabla', 'neg', 'ni', 'notin', 'not', 'nmid', 'nleq', 'ngeq',
  'nless', 'ngtr', 'newline', 'nolimits', 'nearrow', 'nexists', 'natural',
  // \r
  'rho', 'right', 'rightarrow', 'rangle', 'rbrace', 'rceil', 'rfloor', 'rbrack',
  'restriction', 'rightharpoonup',
])

const BS = String.fromCharCode(92)
const CHAR_F = String.fromCharCode(12)
const CHAR_B = String.fromCharCode(8)

function esLetra(c: string | undefined): boolean {
  return c !== undefined && /\p{L}/u.test(c)
}

/** Tramo de letras que arranca en `desde`. */
function tramoDeLetras(texto: string, desde: number): string {
  let fin = desde
  while (fin < texto.length && esLetra(texto[fin])) fin++
  return texto.slice(desde, fin)
}

function formaComandoLatex(letra: string, resto: string): boolean {
  return COMANDOS_LATEX.has(letra + resto)
}

export function escaparBarrasDeLatex(texto: string): string {
  let salida = ''
  let enString = false
  let i = 0
  while (i < texto.length) {
    const c = texto[i]
    if (!enString) {
      if (c === '"') enString = true
      salida += c
      i++
      continue
    }
    if (c === '"') {
      enString = false
      salida += c
      i++
      continue
    }
    if (c !== BS) {
      salida += c
      i++
      continue
    }
    const sig = texto[i + 1]
    if (sig === undefined) {
      salida += BS + BS
      i++
      continue
    }
    if (sig === BS || sig === '"' || sig === '/') {
      salida += c + sig
      i += 2
      continue
    }
    if (sig === 'u') {
      if (/^[0-9a-fA-F]{4}$/.test(texto.slice(i + 2, i + 6))) {
        salida += texto.slice(i, i + 6)
        i += 6
      } else {
        salida += BS + BS
        i++
      }
      continue
    }
    if ('bfnrt'.includes(sig)) {
      const resto = tramoDeLetras(texto, i + 2)
      if (formaComandoLatex(sig, resto)) {
        salida += BS + BS
      } else {
        salida += c + sig
        i += 2
        continue
      }
      i++
      continue
    }
    // Cualquier otra cosa no es un escape JSON: la barra es de LaTeX.
    salida += BS + BS
    i++
  }
  return salida
}

/**
 * Después del parse: `\frac` que llegó como form feed + "rac", etc. Los
 * form feed y backspace nunca son texto legítimo; tab, salto y retorno sólo se
 * restauran si con las letras siguientes forman un comando conocido.
 */
export function restaurarLatexCorrompido(texto: string): string {
  const mapa: Record<string, string> = {
    [CHAR_F]: 'f',
    [CHAR_B]: 'b',
    '\t': 't',
    '\n': 'n',
    '\r': 'r',
  }
  let salida = ''
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    const letra = mapa[c]
    if (letra === undefined) {
      salida += c
      continue
    }
    if (c === CHAR_F || c === CHAR_B || formaComandoLatex(letra, tramoDeLetras(texto, i + 1))) {
      salida += BS + letra
    } else {
      salida += c
    }
  }
  return salida
}
