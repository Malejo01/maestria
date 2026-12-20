/**
 * Compositor de los dos correctores deterministas de respuesta corta.
 *
 * Vive en su propio archivo y no dentro de `short-answer-grading.ts` por una
 * razón explícita: ese módulo declara en su encabezado que la equivalencia
 * numérica está fuera de su alcance y que **no importa** a `numeric-answer.ts`,
 * y `numeric-answer.ts` responde que "quien componga los dos correctores decide
 * el orden". Este es ese quien. Los dos módulos base siguen sin conocerse, y el
 * orden —que es la decisión de diseño que importa— queda en un solo lugar.
 */
import { matchesAcceptedAnswer, normalizeAnswerText } from './short-answer-grading'
import { isNumericallyEquivalent, parseNumericAnswer } from './numeric-answer'
import { mismaInecuacion } from './inecuacion'
import { CORRECCION_CORTA } from './textos'

/**
 * Resultado de la corrección determinista.
 *
 * Casi todo lo que resuelve es un acierto (`isCorrect: true`): no poder resolver una respuesta no es evidencia de
 * que esté mal, es ausencia de evidencia. La única excepción es CF9 (C32): `via: 'repite'`, la respuesta que sólo
 * copia palabras de la consigna, que se resuelve como **incorrecta**. Quien mire `resolved` tiene que mirar también
 * `isCorrect`: `resolved: true` ya no quiere decir «correcta».
 */
export type LocalGrade =
  | { resolved: true; isCorrect: true; via: 'text' | 'numeric' | 'inecuacion' }
  | { resolved: true; isCorrect: false; via: 'repite' | 'varias' }
  | { resolved: false }

const UNRESOLVED: LocalGrade = { resolved: false }

/** Las vías con las que la rama local resuelve. `repite` y `varias` son las dos que resuelven como incorrectas. */
export type ViaLocal = Extract<LocalGrade, { resolved: true }>['via']

/**
 * La devolución al alumno de una corrección local, según la vía. Una sola para el navegador, la ruta de `grade-short-answer`
 * y la de `corregir` de las tareas: `repite` y `varias` son incorrectas por motivos distintos y nunca se confunden.
 */
export function devolucionLocal(via: ViaLocal): string {
  switch (via) {
    case 'repite':
      return CORRECCION_CORTA.repiteLaPregunta
    case 'varias':
      return CORRECCION_CORTA.variasRespuestas
    case 'numeric':
      return CORRECCION_CORTA.equivale
    default:
      return CORRECCION_CORTA.correcto
  }
}

/**
 * Corrección determinista previa a la llamada a Gemini.
 *
 * El orden no es negociable: primero texto, después número, y la IA sólo si
 * ninguno resolvió. Es la única secuencia que aprovecha la asimetría entre los
 * correctores — el determinista no produce falsos positivos (es la obligación
 * dura que se impone `short-answer-grading.ts`) y la IA sí. Al revés, un modelo
 * que alucina se comería el caso que el módulo puro resolvía con certeza.
 *
 * Pensada para correr en el CLIENTE, antes del `fetch`. El modo de falla que
 * origina todo esto es que la llamada de red se cae: en la prueba del
 * 2026-08-10 el endpoint falló ~224 veces y un "13" idéntico al esperado quedó
 * incorrecto. Resolviéndolo en el browser, ese caso deja de depender de que
 * haya red, que es la diferencia entre mitigar el bug y eliminarlo.
 */
export function gradeShortAnswerLocally(studentAnswer: string, acceptedAnswers: string[], consigna?: string): LocalGrade {
  if (typeof studentAnswer !== 'string' || !Array.isArray(acceptedAnswers)) return UNRESOLVED

  if (matchesAcceptedAnswer(studentAnswer, acceptedAnswers)) {
    return { resolved: true, isCorrect: true, via: 'text' }
  }

  // CF9 (C32): repetir la pregunta no es responderla. Va antes de las ramas de equivalencia, pero después del
  // texto exacto: una aceptada nunca cae acá.
  if (repiteLaPregunta(studentAnswer, acceptedAnswers, consigna)) {
    return { resolved: true, isCorrect: false, via: 'repite' }
  }

  // CH4 (C44): varias respuestas pegadas con la correcta adentro no aprueban. Después de CF9 y antes de las equivalencias.
  if (variasRespuestas(studentAnswer, acceptedAnswers, consigna)) {
    return { resolved: true, isCorrect: false, via: 'varias' }
  }

  // M2: un conjunto solución escrito de otra forma (`x ≤ 2`, `2 >= x`,
  // `(-∞; 2]`, "x menor o igual que 2") es el mismo conjunto. Sólo afirma: si
  // no coincide, no dice que esté mal (decide la IA, que sabe que un número
  // solo no es un conjunto).
  if (mismaInecuacion(studentAnswer, acceptedAnswers) === true) {
    return { resolved: true, isCorrect: true, via: 'inecuacion' }
  }

  // CF8 (C31): si la consigna pide simplificar o una forma dada, `6/8`, `0,75` o `9/12` por `3/4` no son
  // la respuesta pedida: la rama local no resuelve las equivalentes y las decide la IA.
  if (consignaPideForma(consigna)) return UNRESOLVED

  const studentValue = parseNumericAnswer(studentAnswer)
  if (studentValue === null) return UNRESOLVED

  // Una aceptada que no es número no invalida el paso, sólo no participa: en
  // `["5 km", "5 kilómetros", "5"]` las dos primeras no parsean y la tercera sí,
  // y es la que decide.
  const matchesNumerically = acceptedAnswers.some((accepted) => {
    if (typeof accepted !== 'string') return false
    const expected = parseNumericAnswer(accepted)
    if (expected === null) return false
    // CF8 (C31): una aceptada escrita con decimales fija la precisión: con `1,41` vale lo que redondea a
    // `1,41` (no `1,42`). Sin decimales escritos (entero, fracción, porcentaje) queda `defaultToleranceFor`:
    // 0 para enteros, que es lo que mantiene "12" distinto de "13".
    const decimales = decimalesEscritos(accepted)
    if (decimales !== null) return Math.abs(Math.round(studentValue * 10 ** decimales) - expected * 10 ** decimales) < 1e-6
    return isNumericallyEquivalent(studentValue, expected)
  })

  return matchesNumerically ? { resolved: true, isCorrect: true, via: 'numeric' } : UNRESOLVED
}

/** Cantidad de decimales de una aceptada escrita como decimal plano (`1,41`, `3.5`); `null` si no lo es. */
function decimalesEscritos(aceptada: string): number | null {
  const m = aceptada.trim().match(/^[+-]?\d+[.,](\d+)$/)
  if (!m) return null
  // `1.500` es mil quinientos (K1): no es un decimal escrito.
  const valor = parseNumericAnswer(aceptada)
  if (valor === null || Number.isInteger(valor)) return null
  return m[1].length
}

/** La consigna pide simplificar, una fracción irreducible o una forma determinada (decimal, fracción, porcentaje, científica). */
const PIDE_FORMA =
  /simplific|irreducible|m[aá]s simple|forma (simple|decimal|fraccionaria|de fracci|cient)|notaci[oó]n cient|(en|como|a) (una )?(fracci[oó]n|decimal|porcentaje|n[uú]mero decimal|n[uú]mero mixto)|expres[aá]\w* (en|como)|escrib[ií]\w* (en|como)|pas[aá]\w* a (fracci|decimal|porcent)|reduc[ií]\w* (la|a)/i

export function consignaPideForma(consigna: string | undefined): boolean {
  return typeof consigna === 'string' && PIDE_FORMA.test(consigna)
}

/** Palabras de 3 o más letras, ya normalizadas (tildes, mayúsculas, signos). */
function palabras(texto: string): string[] {
  return normalizeAnswerText(texto).match(/\p{L}{3,}/gu) ?? []
}

/**
 * CF9 (C32): «repite la pregunta». Con consigna, la respuesta tiene al menos 3 palabras de 3+ letras, todas están en
 * la consigna y la respuesta no contiene ninguna de las aceptadas (ni como parte). Ante la duda no aplica.
 */
export function repiteLaPregunta(studentAnswer: string, acceptedAnswers: string[], consigna?: string): boolean {
  if (typeof consigna !== 'string' || consigna.trim().length === 0) return false
  const propias = palabras(studentAnswer)
  if (propias.length < 3) return false
  const deLaConsigna = new Set(palabras(consigna))
  if (!propias.every((p) => deLaConsigna.has(p))) return false
  const respuesta = normalizeAnswerText(studentAnswer)
  const contieneAceptada = acceptedAnswers.some((a) => {
    const n = typeof a === 'string' ? normalizeAnswerText(a) : ''
    return n.length > 0 && respuesta.includes(n)
  })
  return !contieneAceptada
}

/** Separadores de lista: `,` `;` `/`, salvo la coma decimal entre dos dígitos. */
const SEPARADOR_DE_LISTA = /(?<!\d),|,(?!\d)|[;/]/
const UNIDAS_POR_O = /\s+[oó]\s+/i

const NUMERO_SUELTO = /^[−-]?\d+([.,]\d+)?$/

/**
 * CP4: «1810 1816». Dos o más números sueltos separados por espacios. No aplica si parece un número con espacios de
 * miles (todas las partes después de la primera tienen exactamente 3 cifras: «1 000», «10 500», «1 000 000»).
 */
function numerosPorEspacios(texto: string): string[] | null {
  if (typeof texto !== 'string') return null
  const partes = texto.trim().split(/\s+/).filter((p) => p.length > 0)
  if (partes.length < 2) return null
  if (!partes.every((p) => NUMERO_SUELTO.test(p))) return null
  if (partes.slice(1).every((p) => /^\d{3}$/.test(p))) return null
  // Fecha «d m aaaa» («25 5 1810»): nunca es una lista de respuestas.
  if (partes.length === 3 && /^\d{1,2}$/.test(partes[0]) && /^\d{1,2}$/.test(partes[1]) && /^\d{4}$/.test(partes[2])) return null
  // Con una parte de 4 cifras (un año), solo son «varias» si todas las partes son de 4 cifras («1810 1816»).
  if (partes.some((p) => /^\d{4}$/.test(p)) && !partes.every((p) => /^\d{4}$/.test(p))) return null
  // Hora «12 30», «9 30»: segunda parte de 2 cifras entre 00 y 59 y primera entre 0 y 23.
  if (partes.length === 2 && /^\d{2}$/.test(partes[1]) && Number(partes[1]) <= 59 && /^\d{1,2}$/.test(partes[0]) && Number(partes[0]) <= 23) return null
  return partes
}

/** CP4: consignas donde dos números separados por un espacio pueden ser una sola respuesta (fecha, hora, coordenadas, rango). */
const CONSIGNA_DE_NUMEROS_JUNTOS = /fecha|d[ií]a|mes|hora|coordenad|rango|entre|desde|hasta|latitud|longitud/i

/** Partes de una respuesta si es una lista (3 o más por separadores, o exactamente 2 unidas por « o »); `null` si no lo es. */
export function partesDeLista(texto: string): string[] | null {
  if (typeof texto !== 'string') return null
  const porSeparador = texto.split(SEPARADOR_DE_LISTA).map((p) => p.trim()).filter((p) => p.length > 0)
  if (porSeparador.length >= 3) return porSeparador
  const porO = texto.split(UNIDAS_POR_O).map((p) => p.trim()).filter((p) => p.length > 0)
  if (porO.length === 2 && porSeparador.length <= 2) return porO
  return numerosPorEspacios(texto)
}

/** Una aceptada «tiene separadores» si se parte por `,` `;` `/` o trae « o ». */
function aceptadaConSeparadores(aceptada: string): boolean {
  if (typeof aceptada !== 'string') return false
  return aceptada.split(SEPARADOR_DE_LISTA).length > 1 || UNIDAS_POR_O.test(aceptada) || numerosPorEspacios(aceptada) !== null
}

/** La consigna pide más de una cosa: «nombrá», «mencioná», «enumerá», «cuáles», «dos», «tres»… */
const PIDE_VARIAS = /nombr[aeá]|mencion[aeá]|enumer[aeá]|\blist[aá]\b|cu[aá]les|ejemplos?|\b(dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|varios|varias|todos|todas)\b/i

export function consignaPideVarias(consigna: string | undefined): boolean {
  return typeof consigna === 'string' && PIDE_VARIAS.test(consigna)
}

/** Una parte coincide con alguna aceptada por texto exacto. */
function parteEsAceptada(parte: string, aceptadas: string[]): boolean {
  return matchesAcceptedAnswer(parte, aceptadas)
}

/** Una parte coincide con alguna aceptada por texto o por valor numérico (criterio amplio: sólo achica la regla). */
function parteEsEquivalente(parte: string, aceptadas: string[]): boolean {
  if (matchesAcceptedAnswer(parte, aceptadas)) return true
  const valor = parseNumericAnswer(parte)
  if (valor === null) return false
  return aceptadas.some((a) => {
    const esperado = typeof a === 'string' ? parseNumericAnswer(a) : null
    return esperado !== null && isNumericallyEquivalent(valor, esperado)
  })
}

/**
 * CH4 (C44): «varias respuestas pegadas». La respuesta es una lista (3 o más partes por `,` `;` `/`, o exactamente 2
 * unidas por « o »), al menos una parte es una aceptada y al menos otra no coincide con ninguna. No aplica si alguna
 * aceptada es una lista ni si la consigna pide varias cosas. Ante la duda no aplica y decide la IA.
 */
export function variasRespuestas(studentAnswer: string, acceptedAnswers: string[], consigna?: string): boolean {
  if (!Array.isArray(acceptedAnswers) || acceptedAnswers.length === 0) return false
  if (acceptedAnswers.some(aceptadaConSeparadores)) return false
  if (consignaPideVarias(consigna)) return false
  if (typeof consigna === 'string' && CONSIGNA_DE_NUMEROS_JUNTOS.test(consigna) && numerosPorEspacios(studentAnswer) !== null) return false
  const partes = partesDeLista(studentAnswer)
  if (!partes) return false
  const algunaAcierta = partes.some((p) => parteEsAceptada(p, acceptedAnswers))
  const algunaSobra = partes.some((p) => !parteEsEquivalente(p, acceptedAnswers))
  return algunaAcierta && algunaSobra
}
