import { pilotoVigente } from '@/lib/autodidacta'

/**
 * L40-c (H4) · Las docentes de un curso del instituto no pagan aparte durante el piloto (`MAESTRIA_PILOTO_GRATIS_HASTA`, ese día
 * inclusive, hora argentina; sin la variable o ilegible, el piloto sigue). «Del curso del instituto» es la materia de la docente
 * copiada del programa de un curso suyo abierto, sus grupos y lo que se arma en ellos. Lo demás cuenta para su plan como siempre.
 */
export function cuentaParaElPlanDeLaDocente(
  curso: { delInstituto: boolean },
  env: Record<string, string | undefined> = process.env,
  hoy: Date = new Date(),
): boolean {
  return !(curso.delInstituto && pilotoVigente(env, hoy))
}

/** De qué habla un pedido de la docente. Con varias pistas alcanza con que una sea del curso. */
export interface CursoDelPedido {
  materiaId?: number | null
  grupoId?: number | null
  cuestionarioId?: number | null
  /** Un alumno o una invitación: es del curso solo si TODOS sus grupos con la docente lo son. */
  alumnoId?: string | null
  invitacionId?: number | null
}
