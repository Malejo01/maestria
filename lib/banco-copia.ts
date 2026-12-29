/**
 * LS87 · La copia que se lleva una tarea al sumar una pregunta del banco. Sin dependencias: se importa desde el cliente.
 */
/** La copia que se lleva una tarea al sumar una pregunta del banco: independiente de la guardada. */
export function copiaParaTarea<T extends Record<string, unknown>>(guardada: T): T {
  // `revisar` es una marca del banco (BB1) y `noCuenta`, de la tarea ya rendida (EQE5.2): no viajan.
  const { id: _id, revisar: _revisar, noCuenta: _noCuenta, ...resto } = structuredClone(guardada) as Record<string, unknown>
  void _id
  void _revisar
  void _noCuenta
  return resto as T
}
