import { inicioDe } from '@/lib/navegacion'
import { rolQueFaltaEnLaSesion, type RolGuardado } from '@/lib/session-profile-sync'

const MARCA = 'maestria:rol-recuperado'
/** Si la sesión siguiera vieja después de refrescarla, no se recarga en un bucle. */
const ESPERA_ENTRE_INTENTOS_MS = 60_000

/** Anota el intento. `false`: hubo uno hace poco, o no se puede anotar (y sin anotarlo no hay freno contra el bucle). */
function anotarIntento(rol: string): boolean {
  try {
    // Por rol: dos cambios de cuenta seguidos no se frenan entre sí.
    const [rolAnterior, cuando] = (window.sessionStorage.getItem(MARCA) ?? '').split('|')
    const pasado = Date.now() - Number(cuando)
    if (rolAnterior === rol && pasado >= 0 && pasado < ESPERA_ENTRE_INTENTOS_MS) return false
    window.sessionStorage.setItem(MARCA, `${rol}|${Date.now()}`)
    return true
  } catch {
    return false
  }
}

const INICIOS = ['/', '/aulas', '/teacher']

/** Desde un inicio, al del rol; desde cualquier otra pantalla, `null`: se recarga esa, que puede ser el link que abrió. */
export function destinoAlRecuperar(rol: 'ALUMNO' | 'DOCENTE', pathname: string): string | null {
  return INICIOS.includes(pathname) ? (inicioDe({ rol, esInvitado: false }) ?? '/') : null
}

function cargar(url: string | null) {
  if (url) window.location.replace(url)
  else window.location.reload()
}

/**
 * EQE1.1 · Si la base ya tiene un rol que la sesión no, la refresca y vuelve a cargar la pantalla que corresponde.
 * Carga completa a propósito: cambia el caparazón entero. Devuelve si se ocupó (quien llama no sigue).
 */
export async function recuperarRol(deLaBase: RolGuardado | null | undefined, deLaSesion: RolGuardado | null | undefined, refrescar: () => Promise<void>, ir: (url: string | null) => void = cargar): Promise<boolean> {
  const rol = rolQueFaltaEnLaSesion(deLaBase, deLaSesion)
  if (!rol || !anotarIntento(rol)) return false
  try {
    await refrescar()
  } catch {
    return false
  }
  ir(destinoAlRecuperar(rol, window.location.pathname))
  return true
}
