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

const SOLO_PUNTO_MILES = /^\d{1,3}(?:\.\d{3})+$/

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
  else t = t.replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(',', '.')
  const n = Number(t)
  return Number.isFinite(n) ? n : null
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
  const texto = aTextoPlano(opcion)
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
export function opcionesEquivalentes(opciones: unknown): [number, number] | null {
  if (!Array.isArray(opciones)) return null
  const valores = opciones.map(valorDeOpcion)
  for (let i = 0; i < valores.length; i++) {
    const a = valores[i]
    if (!a) continue
    for (let j = i + 1; j < valores.length; j++) {
      const b = valores[j]
      if (!b || !mismoValor(a.valor, b.valor)) continue
      const conPalabra = (r: string) => /[a-z]{3,}/.test(r)
      if (a.resto === b.resto ? a.resto === '' || conPalabra(a.resto) : (a.resto === '' && conPalabra(b.resto)) || (b.resto === '' && conPalabra(a.resto))) return [i, j]
    }
  }
  return null
}
