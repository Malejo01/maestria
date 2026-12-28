import { inicioDe } from '@/lib/navegacion'
import { rolQueFaltaEnLaSesion, type RolGuardado } from '@/lib/session-profile-sync'

const MARCA = 'maestria:rol-recuperado'
/** Si la sesión siguiera vieja después de refrescarla, no se recarga en un bucle. */
const ESPERA_ENTRE_INTENTOS_MS = 60_000

/** Anota el intento. `false`: hubo uno hace poco, o no se puede anotar (y sin anotarlo no hay freno contra el bucle). */
function anotarIntento(): boolean {
  try {
    const ultimo = Number(window.sessionStorage.getItem(MARCA))
    const pasado = Date.now() - ultimo
    if (ultimo && pasado >= 0 && pasado < ESPERA_ENTRE_INTENTOS_MS) return false
    window.sessionStorage.setItem(MARCA, String(Date.now()))
    return true
  } catch {
    return false
  }
}

/**
 * EQE1.1 · Si la base ya tiene un rol que la sesión no, la refresca y lleva a la persona a su inicio.
 * Carga completa a propósito: cambia el caparazón entero. Devuelve si se ocupó (quien llama no sigue).
 */
export async function recuperarRol(deLaBase: RolGuardado | null | undefined, deLaSesion: RolGuardado | null | undefined, refrescar: () => Promise<void>, ir: (url: string) => void = (url) => window.location.replace(url)): Promise<boolean> {
  const rol = rolQueFaltaEnLaSesion(deLaBase, deLaSesion)
  if (!rol || !anotarIntento()) return false
  try {
    await refrescar()
  } catch {
    return false
  }
  ir(inicioDe({ rol, esInvitado: false }) ?? '/')
  return true
}
