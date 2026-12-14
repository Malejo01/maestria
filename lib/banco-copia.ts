/**
 * LS87 · La copia que se lleva una tarea al sumar una pregunta del banco. Sin dependencias: se importa desde el cliente.
 */
/** La copia que se lleva una tarea al sumar una pregunta del banco: independiente de la guardada. */
export function copiaParaTarea<T extends Record<string, unknown>>(guardada: T): T {
  // `revisar` es una marca del banco (BB1): no viaja a la tarea.
  const { id: _id, revisar: _revisar, ...resto } = structuredClone(guardada) as Record<string, unknown>
  void _id
  void _revisar
  return resto as T
}
