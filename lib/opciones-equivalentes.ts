/**
 * AU6b · B3 — Dos opciones con el mismo valor (7/12 y 7/12; 6/8 y 9/12; 0,5 y 50 %)
 * hacen que la pregunta tenga dos correctas. Chequeo determinista, sin IA:
 * se normaliza el valor numérico de cada opción y, si dos coinciden, la
 * pregunta se descarta (motivo `opciones_equivalentes`) y la reposición pide otra.
 *
 * Conservador a propósito: sólo compara opciones con UN solo número o fracción
 * («7/12», «0,58», «25 %», «7/12 de litro»). Una opción con varios números
 * («2 y 3», «x = 2, y = 5») no se interpreta, y si el texto que rodea al número
 * es distinto en las dos («10 m» y «10 km») no cuentan como equivalentes.
 */

/** «2.500» se lee como 2500 (punto de miles, como en castellano); «0.500» y «2.5» son decimales. */
const SOLO_PUNTO_MILES = /^[1-9]\d{0,2}(?:\.\d{3})+$/

function sinTildes(t: string): string {
  return t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** `\frac{a}{b}` y variantes a `a/b`; sin dólares ni espacios finos. */
function aTextoPlano(opcion: string): string {
  return opcion
    .replace(/\\[dt]?frac\s*\{\s*(-?[\d.,]+)\s*\}\s*\{\s*([\d.,]+)\s*\}/g, '$1/$2')
    .replace(/\\%/g, '%')
    .replace(/\$/g, '')
    .replace(/[  ]/g, ' ')
    .replace(/−/g, '-')
    .trim()
}

function aNumero(token: string): number | null {
  let t = token.trim()
  if (SOLO_PUNTO_MILES.test(t)) t = t.replace(/\./g, '')
  else if (/,/.test(t)) t = t.replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(',', '.')
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/** Donde empieza la justificación que algunos distractores traen detrás del valor. */
const INICIO_DE_JUSTIFICACION = /,?\s+(?:porque|ya que|dado que)(?![\p{L}\d_])|\s[—–]|:\s|\.\s/iu

/** «7/12 de litro, porque se suman los denominadores» pasa a «7/12 de litro»: se compara valor y unidad. */
function sinJustificacion(texto: string): string {
  const m = INICIO_DE_JUSTIFICACION.exec(texto)
  return m ? texto.slice(0, m.index).trim() : texto
}

export interface ValorDeOpcion {
  valor: number
  /** El texto que rodea al número, sin tildes ni signos: para no confundir «10 m» con «10 km». */
  resto: string
}

/**
 * El valor de una opción que es un único número, fracción o porcentaje (con o
 * sin texto alrededor), o `null` si no se puede interpretar sin adivinar.
 */
export function valorDeOpcion(opcion: unknown): ValorDeOpcion | null {
  if (typeof opcion !== 'string') return null
  const texto = sinJustificacion(aTextoPlano(opcion).replace(/^[A-Ha-h]\)\s*/, ''))
  // Expresiones algebraicas, potencias, raíces o igualdades: no se interpretan (2x y x² no son lo mismo).
  if (/[\^²³√·*×_=+<>()]/.test(texto)) return null
  const encontrados: { ini: number; fin: number; valor: number; porcentaje: boolean }[] = []
  const patron = /(-?\d+(?:[.,]\d+)*)\s*\/\s*(\d+(?:[.,]\d+)*)|(-?\d+(?:[.,]\d+)*)(\s*%)?/g
  for (const m of texto.matchAll(patron)) {
    const ini = m.index ?? 0
    if (m[1] !== undefined) {
      const a = aNumero(m[1])
      const b = aNumero(m[2])
      if (a === null || b === null || b === 0) return null
      encontrados.push({ ini, fin: ini + m[0].length, valor: a / b, porcentaje: false })
    } else {
      const n = aNumero(m[3])
      if (n === null) return null
      const porcentaje = m[4] !== undefined
      encontrados.push({ ini, fin: ini + m[0].length, valor: porcentaje ? n / 100 : n, porcentaje })
    }
  }
  if (encontrados.length !== 1) return null
  const [e] = encontrados
  const resto = sinTildes(texto.slice(0, e.ini) + ' ' + texto.slice(e.fin))
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return { valor: e.valor, resto }
}

function mismoValor(a: number, b: number): boolean {
  return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b))
}

/**
 * Los índices de las primeras dos opciones que dan el mismo valor, o `null`.
 * Con el mismo texto alrededor (o sin ninguno en una de las dos).
 */
const HABLA_DE_EQUIVALENCIA = /(?<![\p{L}\d_])(?:equivalentes?|equivale\w*|igual(?:es)? (?:a|que)|mismo valor|no es|no son|no corresponde\w*)(?![\p{L}\d_])/u

export function opcionesEquivalentes(opciones: unknown, enunciado = ''): [number, number] | null {
  if (!Array.isArray(opciones)) return null
  const dichoEnElEnunciado = sinTildes(enunciado)
  // Si la pregunta habla de equivalencia («¿cuál NO es equivalente?»), repetir valor es parte del juego.
  if (HABLA_DE_EQUIVALENCIA.test(dichoEnElEnunciado)) return null
  const valores = opciones.map(valorDeOpcion)
  for (let i = 0; i < valores.length; i++) {
    const a = valores[i]
    if (!a) continue
    for (let j = i + 1; j < valores.length; j++) {
      const b = valores[j]
      if (!b || !mismoValor(a.valor, b.valor)) continue
      // «12» y «12 años» NO son equivalentes (texto alrededor distinto), salvo que esa unidad ya esté en el enunciado.
      const enElEnunciado = (r: string) => /[a-z]{3,}/.test(r) && r.split(' ').filter((w) => w.length >= 3).every((w) => dichoEnElEnunciado.includes(w))
      const iguales = a.resto === b.resto
        ? a.resto === '' || /[a-z]{3,}/.test(a.resto)
        : (a.resto === '' && enElEnunciado(b.resto)) || (b.resto === '' && enElEnunciado(a.resto))
      if (iguales) return [i, j]
    }
  }
  return null
}
