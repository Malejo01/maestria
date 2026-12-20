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
import { matchesAcceptedAnswer } from './short-answer-grading'
import { isNumericallyEquivalent, parseNumericAnswer } from './numeric-answer'
import { mismaInecuacion } from './inecuacion'

/**
 * Resultado de la corrección determinista.
 *
 * Nótese que NO existe el caso "resuelto e incorrecto": este corrector sólo
 * sabe afirmar. No poder resolver una respuesta no es evidencia de que esté
 * mal — es ausencia de evidencia, y confundir las dos cosas es exactamente el
 * bug que este trabajo viene a arreglar.
 */
export type LocalGrade =
  | { resolved: true; isCorrect: true; via: 'text' | 'numeric' | 'inecuacion' }
  | { resolved: false }

const UNRESOLVED: LocalGrade = { resolved: false }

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
