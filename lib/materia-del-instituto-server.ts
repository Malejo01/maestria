import { cursosSinPlan } from '@/lib/plan-del-curso-server'

/**
 * L48-6 (J3) · La materia de un curso del instituto abierto, mientras dure el piloto: solo sus grupos y su programa. Es la misma
 * cuenta que la deja fuera del plan: lo que no se paga no se usa para otra cosa. Si la lectura falla, la materia se trata como
 * personal (la regla de siempre).
 */
export async function esMateriaDelInstituto(docenteId: string, materiaId: number): Promise<boolean> {
  return (await cursosSinPlan(docenteId)).materias.includes(materiaId)
}
