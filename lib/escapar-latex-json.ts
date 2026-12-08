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

/** Qué puede seguir a un comando para que cuente como comando y no como prosa. */
function cierraComando(c: string | undefined): boolean {
  return c === undefined || '{ ^_()[]}|.,;=+-0123456789$'.includes(c) || c === BS
}

export function escaparBarrasDeLatex(texto: string): string {
  let salida = ''
  let enString = false
  let dolares = 0 // `$` sin escapar vistos en el string actual: impar = dentro de una fórmula
  let i = 0
  while (i < texto.length) {
    const c = texto[i]
    if (!enString) {
      if (c === '"') {
        enString = true
        dolares = 0
      }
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
      if (c === '$') dolares++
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
      const esFB = sig === 'b' || sig === 'f'
      // Para n, t y r: sólo dentro de $…$ y con el comando completo (sin letras pegadas).
      const dentro = esFB || (dolares % 2 === 1 && cierraComando(texto[i + 2 + resto.length]))
      if (dentro && formaComandoLatex(sig, resto)) {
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

const FORMULAS = /\$\$[\s\S]*?\$\$|\$[^$]*\$|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/g

const CHAR_T = String.fromCharCode(9)
const CHAR_N = String.fromCharCode(10)
const CHAR_R = String.fromCharCode(13)

function restaurarTramo(texto: string, soloFormula: boolean): string {
  const mapa: Record<string, string> = { [CHAR_T]: 't', [CHAR_N]: 'n', [CHAR_R]: 'r' }
  let salida = ''
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (c === CHAR_F || c === CHAR_B) {
      salida += BS + (c === CHAR_F ? 'f' : 'b')
      continue
    }
    const letra = mapa[c]
    if (letra === undefined || !soloFormula) {
      salida += c
      continue
    }
    const resto = tramoDeLetras(texto, i + 1)
    if (formaComandoLatex(letra, resto) && cierraComando(texto[i + 1 + resto.length])) {
      salida += BS + letra
    } else {
      salida += c
    }
  }
  return salida
}

/**
 * Después del parse: un comando que llegó como form feed + "rac", etc. Form
 * feed y backspace nunca son texto legítimo: se restauran siempre. Tab, salto
 * y retorno sólo dentro de una fórmula (dólares, paréntesis o corchetes de
 * LaTeX) y si lo que sigue es un comando completo: en prosa son texto real.
 */
export function restaurarLatexCorrompido(texto: string): string {
  let salida = ''
  let ultimo = 0
  for (const m of texto.matchAll(FORMULAS)) {
    const ini = m.index ?? 0
    salida += restaurarTramo(texto.slice(ultimo, ini), false) + restaurarTramo(m[0], true)
    ultimo = ini + m[0].length
  }
  return salida + restaurarTramo(texto.slice(ultimo), false)
}

/**
 * AU6b · B2 — Un comando LaTeX suelto en prosa (`\frac{2}{3}` sin `$`) se ve
 * como código. Se envuelve en `$…$`. No toca la prosa sin barras, ni lo que ya
 * está entre `$…$`, `$$…$$`, `\(…\)` o `\[…\]`. Si los `$` de la prosa quedan
 * desparejos no se arriesga y devuelve el texto tal cual.
 */
const TRAMOS_DE_FORMULA = /\$\$[\s\S]*?\$\$|\$[^$]*\$|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/g
/** Comando + argumentos entre llaves/corchetes + sub/superíndices (`\lim_{x \to 0}`, `\frac{2}{3}`). */
const COMANDO_SUELTO = /\\[a-zA-Z]+(?:\s*(?:[_^]\s*)?(?:\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}|\[[^\]]*\]|[_^][A-Za-z0-9]))*/g

/** Sólo comandos de LaTeX reconocibles: una barra seguida de "u0041" o "n" en prosa no es una fórmula. */
const COMANDOS_ENVOLVIBLES = new Set([
  'frac', 'dfrac', 'tfrac', 'sqrt', 'lim', 'to', 'cdot', 'times', 'div', 'sum', 'prod', 'int', 'infty',
  'leq', 'geq', 'neq', 'le', 'ge', 'ne', 'approx', 'pm', 'mp', 'sin', 'cos', 'tan', 'log', 'ln', 'exp',
  'alpha', 'beta', 'gamma', 'delta', 'Delta', 'theta', 'pi', 'sigma', 'lambda', 'mu', 'omega', 'Omega',
  'vec', 'overline', 'binom', 'left', 'right', 'text', 'rightarrow', 'Rightarrow', 'leftarrow', 'in', 'notin',
  'subset', 'cup', 'cap', 'forall', 'exists', 'partial', 'nabla', 'degree', 'circ', 'angle', 'hat', 'bar',
])

/** Lo que puede haber entre dos comandos para que sigan siendo una sola fórmula. */
const ENTRE_COMANDOS = /^\s?[()[\]|+\-=<>]?\s?$/

function envolverTramo(prosa: string): string {
  const comandos = [...prosa.matchAll(COMANDO_SUELTO)].filter((m) => {
    const nombre = /^\\([a-zA-Z]+)/.exec(m[0])?.[1] ?? ''
    return COMANDOS_ENVOLVIBLES.has(nombre)
  })
  if (comandos.length === 0) return prosa
  // Se juntan los comandos contiguos en un solo tramo: `\left(\frac{1}{2}\right)` es UNA fórmula.
  const tramos: { ini: number; fin: number; ultimo: string }[] = []
  for (const m of comandos) {
    const ini = m.index ?? 0
    const fin = ini + m[0].length
    const previo = tramos[tramos.length - 1]
    if (previo && ENTRE_COMANDOS.test(prosa.slice(previo.fin, ini))) {
      previo.fin = fin
      previo.ultimo = m[0]
    } else {
      tramos.push({ ini, fin, ultimo: m[0] })
    }
  }
  let salida = ''
  let cursor = 0
  for (const t of tramos) {
    let fin = t.fin
    // `\right` o `\bigr` cierran con su delimitador.
    if (/^\\(?:right|bigr|Bigr)/.test(t.ultimo) && /[)\]|]/.test(prosa[fin] ?? '')) fin++
    salida += prosa.slice(cursor, t.ini) + '$' + prosa.slice(t.ini, fin).trim() + '$'
    cursor = fin
  }
  return salida + prosa.slice(cursor)
}

function envolverEnProsa(prosa: string): string {
  // Lo que está entre backticks es código: no se toca.
  return prosa
    .split(/(`[^`]*`)/)
    .map((parte) => (parte.startsWith('`') && parte.endsWith('`') && parte.length > 1 ? parte : envolverTramo(parte)))
    .join('')
}

export function envolverLatexSuelto(texto: string): string {
  if (!texto.includes(BS)) return texto
  let salida = ''
  let ultimo = 0
  for (const m of texto.matchAll(TRAMOS_DE_FORMULA)) {
    const ini = m.index ?? 0
    const prosa = texto.slice(ultimo, ini)
    if (prosa.includes('$')) return texto
    salida += envolverEnProsa(prosa) + m[0]
    ultimo = ini + m[0].length
  }
  const resto = texto.slice(ultimo)
  if (resto.includes('$')) return texto
  return salida + envolverEnProsa(resto)
}
