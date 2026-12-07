/**
 * AT5 · El nombre de un tema para quien estudia. Los temarios traen textos
 * curriculares enteros («Sistemas del cuerpo humano: Localización y función
 * general de órganos de sostén, digestivo…»); lo que identifica al tema es lo
 * que va antes de los dos puntos, sin paréntesis ni enumeraciones. Sin IA y sin
 * tocar los datos: el texto completo queda para un `title` o para el detalle.
 */

export const LARGO_TEMA_CORTO_ALUMNO = 48

/** Abreviaturas cuyo punto no cierra una frase. */
const ABREVIATURAS = /(?<![\p{L}\d_])(vs|etc|ej|aprox|art|nro|sr|sra|dr|dra|s)\./giu
const MARCA_PUNTO = '\u0001'

/** Palabras que no pueden quedar colgando al final de un nombre cortado. */
const COLGANTES = new Set(['y', 'e', 'o', 'u', 'de', 'del', 'la', 'el', 'los', 'las', 'en', 'con', 'a', 'al', 'por', 'para', 'su', 'sus', 'un', 'una', 'como', 'vs', 'que', 'sobre', 'entre'])

function sinColgantes(texto: string): string {
  const palabras = texto.replace(/[\s,;:.\-–—]+$/u, '').split(/\s+/)
  while (palabras.length > 1 && COLGANTES.has(palabras[palabras.length - 1].toLowerCase())) palabras.pop()
  return palabras.join(' ').replace(/[\s,;:.\-–—]+$/u, '')
}

const conMayuscula = (texto: string) => texto.charAt(0).toLocaleUpperCase('es') + texto.slice(1)

export function temaCortoParaAlumno(texto: string | null | undefined, largo = LARGO_TEMA_CORTO_ALUMNO): string {
  const entero = (texto ?? '').replace(/\s+/g, ' ').trim()
  if (!entero) return ''
  // «Unidad 3: Números racionales» / «Unidad III — Números racionales»: el rótulo no nombra el tema.
  const sinRotulo = entero.replace(/^(?:unidad|eje|bloque|módulo|modulo|tema)\s+(?:\d+|[ivxlc]+)\s*[:.\-–—]\s*/iu, '') || entero
  const protegido = sinRotulo.replace(ABREVIATURAS, (m) => m.slice(0, -1) + MARCA_PUNTO)
  const corte = protegido.search(/[:;(]|\.(?![\p{L}\d])|\s[—–]\s/u)
  const titulo = (corte > 0 ? protegido.slice(0, corte) : protegido).split(MARCA_PUNTO).join('.').trim()
  const base = sinColgantes(titulo) || sinRotulo
  if (base.length <= largo) return conMayuscula(base)

  // Largo: primero se prueba por la coma («Fuentes, formas y usos»), después por palabra con «…».
  const coma = base.lastIndexOf(',', largo)
  if (coma >= 12) return conMayuscula(sinColgantes(base.slice(0, coma)))
  const recorte = base.slice(0, largo - 1)
  const espacio = recorte.lastIndexOf(' ')
  const palabras = sinColgantes(espacio >= 12 ? recorte.slice(0, espacio) : recorte)
  return `${conMayuscula(palabras)}…`
}
