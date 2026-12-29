/**
 * L58 · C690 — «Empezar con el diagnóstico» lo empieza: el botón deja el pedido y la materia, al cargar, lo toma.
 * Va en sessionStorage y no en la dirección: un link ajeno, «atrás» o recargar no gastan el diagnóstico gratis.
 */
const CLAVE = 'maestria:abrir-diagnostico'
const VIGENCIA_MS = 2 * 60_000

export function pedirDiagnosticoAlAbrir(materiaId: number): void {
  try {
    window.sessionStorage.setItem(CLAVE, `${materiaId}.${Date.now()}`)
  } catch {
    // Sin almacenamiento se llega igual a la materia, con «Hacer el diagnóstico».
  }
}

export function tomarPedidoDeDiagnostico(materiaId: number): boolean {
  try {
    const [id, cuando] = (window.sessionStorage.getItem(CLAVE) ?? '').split('.')
    if (Number(id) !== materiaId) return false
    window.sessionStorage.removeItem(CLAVE)
    return Date.now() - Number(cuando) <= VIGENCIA_MS
  } catch {
    return false
  }
}
