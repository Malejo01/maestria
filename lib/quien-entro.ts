import { isAdminEmail } from '@/lib/ai-rate-limit'
import type { Modalidad } from '@/lib/modalidad'
import type { ContextoAlumno } from '@/lib/contexto-alumno'
import type { PerfilDeInicio } from '@/lib/perfil-de-inicio'
import type { UserRole } from '@/lib/types'

/** Lo que el caparazón necesita saber de quién está mirando. */
export interface QuienEntro {
  nombre: string
  email: string | null
  rol: UserRole | null
  esInvitado: boolean
  /**
   * H4: si está en la lista de admin (`ADMIN_EMAILS`, la misma `isAdminEmail`
   * de /admin/planes y /admin/ai-usage). Sólo decide si el menú de la cuenta
   * muestra los links a esas pantallas; ellas se protegen solas (404 al resto).
   */
  esAdmin: boolean
  /** AG2 · Cómo da clases el docente (la barra llama «Grupos» o «Alumnos» a su destino). null si no se sabe. */
  modalidad?: Modalidad | null
  /** AN1 · La preferencia de vista del inicio (cookie), o null si no eligió. */
  inicio?: PerfilDeInicio | null
  /** BJ3 · Lo que tiene el alumno, de la cookie de contexto (null: no se sabe, barra de siempre). */
  contextoAlumno?: ContextoAlumno | null
}

/**
 * Del viewer del servidor al caparazón. Se resuelve en el servidor porque la
 * lista de admin es una variable de entorno que el navegador no ve.
 */
export function quienEntroDe(
  viewer: { displayName: string; email: string | null; role: UserRole | null; isGuest: boolean } | null,
  modalidad: Modalidad | null = null,
  inicio: PerfilDeInicio | null = null,
  contextoAlumno: ContextoAlumno | null = null,
): QuienEntro | null {
  if (!viewer) return null
  return {
    nombre: viewer.displayName,
    email: viewer.email,
    rol: viewer.role,
    esInvitado: viewer.isGuest,
    esAdmin: !viewer.isGuest && isAdminEmail(viewer.email),
    modalidad,
    inicio,
    contextoAlumno,
  }
}
