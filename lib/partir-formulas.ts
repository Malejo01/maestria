/**
 * EQD5.2 · Parte un texto escrito a mano en texto y fórmulas. Ante la duda es texto: un «$» suelto o un precio se ven como se
 * escribieron. Una fórmula en línea va en un renglón, sin espacios pegados a los «$», sin un número justo después del que cierra
 * («$100-$200») y con algo que la delate (un comando, un operador o un solo símbolo).
 * Pegada a una letra no abre («U$S», «AR$», «x$y$»): es plata o un error de tipeo, no una fórmula.
 */
export interface PedazoDeTexto {
  texto: string
  formula: boolean
}

const CANDIDATA = /(?<!\\)\$\$([\s\S]+?)\$\$|(?<![\\$\p{L}])\$(?![\s$])((?:\\[^\n]|[^$\\\n])+?)(?<!\s)\$(?![$\d])/gu
const PARECE_FORMULA = /\\[a-zA-Z]+|[\^_{}=<>+\-*/]|^[a-zA-Z0-9]{1,2}$|^[a-zA-Z]\([^()]*\)$|^\|[^|]+\|$/

export function partirFormulas(texto: string): PedazoDeTexto[] {
  const pedazos: PedazoDeTexto[] = []
  let desde = 0
  for (const m of texto.matchAll(CANDIDATA)) {
    const enLinea = m[2]
    if (enLinea !== undefined && !PARECE_FORMULA.test(enLinea)) continue
    if (m.index > desde) pedazos.push({ texto: texto.slice(desde, m.index), formula: false })
    pedazos.push({ texto: m[0], formula: true })
    desde = m.index + m[0].length
  }
  if (desde < texto.length) pedazos.push({ texto: texto.slice(desde), formula: false })
  return pedazos
}
