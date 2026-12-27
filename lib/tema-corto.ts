/**
 * AT5 · El nombre de un tema para quien estudia. Los temarios traen textos
 * curriculares enteros («Sistemas del cuerpo humano: Localización y función
 * general de órganos de sostén, digestivo…»); lo que identifica al tema es lo
 * que va antes de los dos puntos, sin paréntesis ni enumeraciones. Sin IA y sin
 * tocar los datos: el texto completo queda para un `title` o para el detalle.
 */

import { CATEGORIA_POR_DEFECTO } from '@/lib/importar-moodle-constantes'
import { TEMA_SIN_CATEGORIA } from '@/lib/textos'

export const LARGO_TEMA_CORTO_ALUMNO = 48
/** LS16 · En los botones de práctica el texto puede ocupar dos renglones: se corta mucho menos. */
export const LARGO_TEMA_EN_BOTON = 80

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

/**
 * EQD2.5 · El nombre de un tema como lo lee el alumno: lo que vino de Moodle sin categoría es «Sin tema». Solo cambia cómo se
 * muestra: el dato, las claves y lo que se manda al servidor siguen con el nombre guardado.
 */
export const nombreDeTemaParaAlumno = <T extends string | null | undefined>(tema: T): T | string => (tema?.trim() === CATEGORIA_POR_DEFECTO ? TEMA_SIN_CATEGORIA : tema)

const conMayuscula = (texto: string) => texto.charAt(0).toLocaleUpperCase('es') + texto.slice(1)

export function temaCortoParaAlumno(texto: string | null | undefined, largo = LARGO_TEMA_CORTO_ALUMNO): string {
  const entero = nombreDeTemaParaAlumno((texto ?? '').replace(/\s+/g, ' ').trim())
  if (!entero) return ''
  // «Unidad 3: Números racionales» / «Unidad III — Números racionales»: el rótulo no nombra el tema.
  const sinRotulo = entero.replace(/^(?:unidad|eje|bloque|módulo|modulo|tema)\s+(?:\d+|[ivxlc]+)\s*[:.\-–—]\s*/iu, '') || entero
  // Fórmulas `$…$`: se esconden para que ningún corte caiga adentro.
  const formulas: string[] = []
  const protegido = sinRotulo
    .replace(/\$[^$]*\$/g, (m) => {
      formulas.push(m)
      return `\u0002${formulas.length - 1}\u0003`
    })
    .replace(ABREVIATURAS, (m) => m.slice(0, -1) + MARCA_PUNTO)
  const devolver = (t: string) =>
    t
      .replace(/\u0002(\d+)\u0003/g, (_, i) => formulas[Number(i)])
      .split(MARCA_PUNTO)
      .join('.')
  const corte = protegido.search(/[:;(]|\.(?![\p{L}\d])|\s[—–]\s/u)
  let titulo = corte > 0 ? protegido.slice(0, corte) : protegido
  if (corte > 0 && protegido[corte] === '(') {
    // «Ecuaciones (1.er grado) y sistemas»: si tras el paréntesis cerrado sigue texto, se saca el paréntesis y se conserva el resto.
    const cierre = protegido.indexOf(')', corte)
    const resto = cierre > 0 ? protegido.slice(cierre + 1).trim() : ''
    if (resto && /^[\p{L}\d]/u.test(resto) && !/^[:;]/.test(resto)) titulo = `${protegido.slice(0, corte).trim()} ${resto}`
  }
  titulo = devolver(titulo).trim()
  if (/\$/.test(titulo) && (titulo.match(/\$/g) ?? []).length % 2 === 1) titulo = devolver(protegido).trim()
  const base = sinColgantes(titulo) || sinRotulo
  const cerrada = (t: string) => (t.match(/\$/g) ?? []).length % 2 === 0
  if (base.length <= largo || !cerrada(base)) return conMayuscula(base)

  // Largo: primero se prueba por la coma («Fuentes, formas y usos»), después por palabra con «…».
  const coma = base.lastIndexOf(',', largo)
  if (coma >= 12 && cerrada(base.slice(0, coma))) return conMayuscula(sinColgantes(base.slice(0, coma)))
  const recorte = base.slice(0, largo - 1)
  const espacio = recorte.lastIndexOf(' ')
  const palabras = sinColgantes(espacio >= 12 ? recorte.slice(0, espacio) : recorte)
  return cerrada(palabras) ? `${conMayuscula(palabras)}…` : conMayuscula(base)
}
