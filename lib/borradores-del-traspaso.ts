/**
 * L53 (C652) · De qué invitados a qué cuenta pasan los borradores del navegador: el de la cookie y, si estaba unido a otro, el vigente
 * (es el id con el que el navegador lo veía). Va en la respuesta solo cuando el reclamo se hizo.
 */
export function borradoresDe(invitadoDeLaCookie: string, cuenta: string, vigente?: string, materias?: Record<string, number>): { de: string[]; a: string; materias?: Record<string, number> } {
  return { de: vigente ? [invitadoDeLaCookie, vigente] : [invitadoDeLaCookie], a: cuenta, ...(materias ? { materias } : {}) }
}
