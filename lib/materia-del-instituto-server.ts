import { cursosSinPlan, cursosSinPlanOFalla } from '@/lib/plan-del-curso-server'

/**
 * L48-6 (J3) · La materia de un curso del instituto abierto, mientras dure el piloto: solo sus grupos y su programa. Es la misma
 * cuenta que la deja fuera del plan: lo que no se paga no se usa para otra cosa. Si la lectura falla, la materia se trata como
 * personal (la regla de siempre).
 */
export async function esMateriaDelInstituto(docenteId: string, materiaId: number): Promise<boolean> {
  return (await cursosSinPlan(docenteId)).materias.includes(materiaId)
}

/** L53 · Antes de borrar: si la lectura falla, lanza. Tratarla como personal borraría en cascada el grupo con sus alumnos. */
export async function esMateriaDelInstitutoOFalla(docenteId: string, materiaId: number): Promise<boolean> {
  return (await cursosSinPlanOFalla(docenteId)).materias.includes(materiaId)
}
