import { diaArgentino, fechaDelPilotoIlegible, pilotoVigente } from '@/lib/autodidacta'
import { venceElDelLinkDeCurso } from '@/lib/cursos-institucion'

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

/** L61-3 · El último día del piloto como «15/3», para decirlo en /institutos. Null sin la variable, ilegible o ya pasado. */
export function pilotoHastaParaMostrar(env: Record<string, string | undefined>, hoy: Date): string | null {
  const ultimo = (env.MAESTRIA_PILOTO_GRATIS_HASTA ?? '').trim()
  if (!ultimo || fechaDelPilotoIlegible(env) || !pilotoVigente(env, hoy)) return null
  const [, mes, dia] = ultimo.split('-')
  return `${Number(dia)}/${Number(mes)}`
}

/**
 * L62-1 · El link de un curso vence en la más tardía de dos fechas: +30 días o el fin del último día del piloto (en
 * Argentina). Sin la variable o ilegible, +30. Así uno armado a principios de enero no vence en plenas mesas.
 */
export function vencimientoDelLinkDeCurso(env: Record<string, string | undefined>, ahora: Date): Date {
  const base = venceElDelLinkDeCurso(ahora)
  const ultimo = (env.MAESTRIA_PILOTO_GRATIS_HASTA ?? '').trim()
  if (!ultimo || fechaDelPilotoIlegible(env)) return base
  const finDelPiloto = new Date(`${ultimo}T23:59:59.999-03:00`)
  return finDelPiloto > base ? finDelPiloto : base
}
