/**
 * EQD5.2 · Parte un texto escrito a mano en texto y fórmulas. Entre «$» es fórmula salvo que parezca prosa o plata: fuera de
 * los `\comandos` no hay palabras (tres letras seguidas que no sean una función o puntos como ABC). Pegado a una letra antes
 * («U$S», «AR$», «x$y$») solo abre si adentro hay un comando («ángulo$\alpha$»).
 */
export interface PedazoDeTexto {
  texto: string
  formula: boolean
}

const FUNCIONES = new Set(['sen', 'sin', 'cos', 'tan', 'tg', 'cot', 'sec', 'csc', 'cosec', 'arcsen', 'arcsin', 'arccos', 'arctan', 'arctg', 'senh', 'sinh', 'cosh', 'tanh', 'log', 'exp', 'lim', 'lím', 'max', 'máx', 'min', 'mín', 'sup', 'inf', 'mcd', 'mcm', 'det', 'dim', 'ker', 'mod'])

function esFormula(contenido: string): boolean {
  if (/^\s*[a-zA-Z]{1,3}\s*$/.test(contenido)) return true
  // El texto de `\text{…}` y los nombres de los comandos no cuentan como palabras.
  const resto = contenido.replace(/\\(?:text\w*|mathrm|operatorname)\{[^{}]*\}/g, ' ').replace(/\\[a-zA-Z]+|\\./g, ' ')
  if (!contenido.trim()) return false
  const palabras = resto.match(/\p{L}{2,}/gu) ?? []
  const sueltas = palabras.filter((p) => !FUNCIONES.has(p.toLowerCase()))
  const enMinuscula = sueltas.some((p) => p !== p.toUpperCase())
  if (sueltas.some((p) => p.length >= 3 && (p !== p.toUpperCase() || enMinuscula))) return false
  // «$5 en $», «$5 y $»: empieza como un precio y sigue hablando.
  return !(/^\d/.test(resto.trim()) && (enMinuscula || /\s[yo]\s/.test(resto)))
}

/** Dónde cierra lo que abre en `desde`: el primer «$» sin barra adelante, o -1. */
function cierre(texto: string, desde: number): number {
  for (let i = desde + 1; i < texto.length; i += 1) {
    if (texto[i] === '\\') i += 1
    else if (texto[i] === '$') return i
  }
  return -1
}

export function partirFormulas(texto: string): PedazoDeTexto[] {
  const pedazos: PedazoDeTexto[] = []
  let desde = 0
  const formula = (inicio: number, fin: number) => {
    if (inicio > desde) pedazos.push({ texto: texto.slice(desde, inicio), formula: false })
    pedazos.push({ texto: texto.slice(inicio, fin), formula: true })
    desde = fin
  }
  let i = 0
  while (i < texto.length) {
    if (texto[i] === '\\') {
      i += 2
    } else if (texto.startsWith('$$', i)) {
      const fin = texto.indexOf('$$', i + 2)
      if (fin > i + 2) formula(i, fin + 2)
      i = fin > i + 2 ? fin + 2 : i + 2
    } else if (texto[i] === '$') {
      const fin = cierre(texto, i)
      const contenido = fin < 0 ? '' : texto.slice(i + 1, fin)
      const pegado = i > desde && /\p{L}/u.test(texto[i - 1])
      // Un número justo después del que cierra es otro precio («$100-$200»).
      if (fin > 0 && !/\d/.test(texto[fin + 1] ?? '') && (!pegado || /\\[a-zA-Z]/.test(contenido)) && esFormula(contenido)) {
        formula(i, fin + 1)
        i = fin + 1
      } else {
        i += 1
      }
    } else {
      i += 1
    }
  }
  if (desde < texto.length) pedazos.push({ texto: texto.slice(desde), formula: false })
  return pedazos
}
