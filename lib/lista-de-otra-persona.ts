/**
 * EQC6.4 · Mis tareas se recarga sola cuando la lista en pantalla era de otra persona (un celular, dos alumnos). La marca
 * vive en `sessionStorage`, sobrevive a la recarga y se borra al leerla: así la pantalla nueva dice por qué cambió.
 */
const MARCA = 'maestria:lista-de-otra-persona'

export function recargarPorOtraPersona(): void {
  try {
    window.sessionStorage.setItem(MARCA, '1')
  } catch {
    // Sin sessionStorage se recarga igual; solo falta la línea.
  }
  window.location.reload()
}

/** `true` una sola vez después de `recargarPorOtraPersona`. */
export function leerRecargaPorOtraPersona(): boolean {
  try {
    if (!window.sessionStorage.getItem(MARCA)) return false
    window.sessionStorage.removeItem(MARCA)
    return true
  } catch {
    return false
  }
}
