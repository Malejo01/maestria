/**
 * EQC14.1 · Un código que se baja cuando hace falta. A diferencia de `lazy`/`dynamic`, un pedido que falla no queda
 * recordado: la próxima vez que se pide, se vuelve a importar (sin red, «Reintentar» de verdad reintenta).
 */
export function crearCarga<M>(importar: () => Promise<M>) {
  let valor: M | null = null
  let enCurso: Promise<M> | null = null
  const oyentes = new Set<() => void>()
  return {
    leer: () => valor,
    suscribir(oyente: () => void) {
      oyentes.add(oyente)
      return () => {
        oyentes.delete(oyente)
      }
    },
    pedir(): Promise<M> {
      if (valor) return Promise.resolve(valor)
      enCurso ??= importar().then(
        (m) => {
          valor = m
          oyentes.forEach((avisar) => avisar())
          return m
        },
        (error: unknown) => {
          enCurso = null
          throw error
        },
      )
      return enCurso
    },
    /** Para los tests. */
    olvidar() {
      valor = null
      enCurso = null
    },
  }
}
