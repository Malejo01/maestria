/**
 * BD10 · A dónde lleva «Ir al inicio» en la 404, según quién mira.
 *
 * Pura a propósito (la 404 raíz no puede depender de nada que falle sin
 * sesión): recibe lo mínimo del visitante y devuelve una ruta.
 *  - docente: su inicio (/teacher)
 *  - alumno con cuenta: sus tareas (/aulas)
 *  - invitado: su aula, que también vive en /aulas
 *  - sin sesión: la entrada (/)
 */
export interface QuienPideInicio {
  role: string | null
  isGuest: boolean
}

export function inicioPorRol(quien: QuienPideInicio | null | undefined): string {
  if (!quien) return '/'
  if (quien.isGuest) return '/aulas'
  if (quien.role === 'DOCENTE') return '/teacher'
  return '/aulas'
}
