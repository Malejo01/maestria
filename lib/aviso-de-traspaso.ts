/**
 * EQD8.4 · La bienvenida va por encima de «Mis tareas» y hace el traspaso del invitado: la lista, leída antes, se tiene que
 * releer. El aviso queda pendiente hasta que alguien lo atiende (una sola vez), monte antes o después.
 */
let pendiente = false
const oyentes = new Set<() => void>()

export function avisarTraspasoHecho(): void {
  pendiente = true
  oyentes.forEach((atender) => atender())
}

/** Devuelve cómo dejar de escuchar. */
export function alHaberTraspaso(releer: () => void): () => void {
  const atender = () => {
    if (!pendiente) return
    pendiente = false
    releer()
  }
  oyentes.add(atender)
  atender()
  return () => {
    oyentes.delete(atender)
  }
}
