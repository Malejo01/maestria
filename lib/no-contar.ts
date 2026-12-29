/**
 * EQE5.2 (J10) · «No contar esta pregunta» en una tarea ya rendida. Parte pura.
 *
 * La marca es `noCuenta: true` en la pregunta guardada y en `answer_payload` de cada respuesta a ella (nunca `is_correct` nulo: eso
 * es «espera corrección»). `quiz_attempts.total_questions` queda siendo «las que cuentan»: así quien no la respondió (sin fila en
 * `quiz_answers`) también deja de tenerla en la cuenta, y volver a contarla la devuelve.
 */
type ConMarca = { id?: unknown; noCuenta?: unknown }

export const noCuenta = (p: unknown): boolean => (p as ConMarca | null)?.noCuenta === true

export const idsSinContar = (preguntas: readonly unknown[]): string[] => preguntas.filter(noCuenta).map((p) => String((p as ConMarca).id))

/** Vacía cuenta como «alguna»: borrar todas las preguntas se trata como siempre. */
export const quedaAlgunaQueCuente = (preguntas: readonly unknown[]) => preguntas.length === 0 || preguntas.some((p) => !noCuenta(p))

/** La pregunta sin la marca. Lo que no es un objeto queda igual. */
function sinMarca<T>(p: T): T {
  if (!p || typeof p !== 'object' || !('noCuenta' in p)) return p
  const { noCuenta: _marca, ...resto } = p as T & ConMarca
  return resto as T
}

/** Para copiar una tarea (duplicar): la copia nace sin marcas, nadie la rindió. */
export const sinMarcas = <T>(preguntas: readonly T[]): T[] => preguntas.map(sinMarca)

export const conLaMarca = <T>(p: T, marcada: boolean): T => (marcada ? { ...p, noCuenta: true } : sinMarca(p))

/** Al guardar la edición: la marca solo se cambia con «No contar», así que manda la guardada (por id), no lo que llega. */
export function conservarMarcas(guardadas: readonly unknown[], nuevas: readonly unknown[]): unknown[] {
  const marcadas = new Set(idsSinContar(guardadas))
  return nuevas.map((p) => (p && typeof p === 'object' ? conLaMarca(p, marcadas.has(String((p as ConMarca).id))) : p))
}
