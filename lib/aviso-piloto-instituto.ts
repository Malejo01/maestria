import { diaArgentino, fechaDelPilotoIlegible, pilotoVigente } from '@/lib/autodidacta'

/**
 * L48-7 (J4) · El aviso de que los cursos del instituto van a contar en el plan personal: desde 15 días antes del último día
 * gratis (`MAESTRIA_PILOTO_GRATIS_HASTA`) y hasta ese día inclusive, en hora argentina. La cuenta en sí la decide
 * `cuentaParaElPlanDeLaDocente` (lib/plan-del-curso.ts). Sin la variable o ilegible no hay fecha que avisar.
 */
export const DIAS_DE_AVISO_DEL_PILOTO = 15

export interface AvisoDelFinDelPiloto {
  /** AAAA-MM-DD. */
  ultimoDiaGratis: string
  primerDiaEnElPlan: string
}

const UN_DIA = 86_400_000
const enMs = (dia: string) => Date.parse(`${dia}T00:00:00Z`)

export function avisoDelFinDelPiloto(env: Record<string, string | undefined>, hoy: Date): AvisoDelFinDelPiloto | null {
  const ultimo = (env.MAESTRIA_PILOTO_GRATIS_HASTA ?? '').trim()
  if (!ultimo || fechaDelPilotoIlegible(env) || !pilotoVigente(env, hoy)) return null
  if (enMs(ultimo) - enMs(diaArgentino(hoy)) > DIAS_DE_AVISO_DEL_PILOTO * UN_DIA) return null
  return { ultimoDiaGratis: ultimo, primerDiaEnElPlan: new Date(enMs(ultimo) + UN_DIA).toISOString().slice(0, 10) }
}
