/**
 * Tanda AY · AY2 y AY3 — Los mails opcionales de seguimiento al docente
 * (puros). Sólo al docente: nunca se le escribe al alumno. Salen una vez por
 * día como mucho, dentro de /api/cron/mails-docente, y están apagados por
 * defecto: hace falta MAESTRIA_MAILS_ACTIVOS=1 y la variable de cada tipo.
 */
import { avisoDeExamenQueCorresponde, cuandoRinde, examenMasCercano, momentoDelAvisoDeInvitacion, DIAS_DEL_PRIMER_AVISO, DIAS_DEL_SEGUNDO_AVISO, type AlumnoParaExamen, type InvitacionParaAvisar } from '@/lib/avisos-ay'
import { temaCorto } from '@/lib/alumnos-docente'
import { diasHasta } from '@/lib/preparacion'
import { MAILS_SEGUIMIENTO as M } from '@/lib/textos'

type Env = Record<string, string | undefined>

export const VARIABLE_DE_MAIL = {
  invitado_sin_entrar: 'MAESTRIA_MAIL_INVITADO_SIN_ENTRAR',
  examen_cerca: 'MAESTRIA_MAIL_EXAMEN_CERCA',
} as const
export type TipoDeSeguimiento = keyof typeof VARIABLE_DE_MAIL

/** La válvula: con MAESTRIA_MAILS_ACTIVOS apagado, o sin la variable del tipo en `1`, no se manda nada. */
export function mailDeSeguimientoPrendido(env: Env, tipo: TipoDeSeguimiento): boolean {
  return env.MAESTRIA_MAILS_ACTIVOS === '1' && env[VARIABLE_DE_MAIL[tipo]] === '1'
}

const MS_DIA = 24 * 60 * 60 * 1000

/**
 * Las invitaciones que cumplieron 48 h en las últimas 24 (cada una entra en un
 * solo mail diario, el de la corrida que sigue a las 48 h).
 */
export function invitacionesQueCumplieronEnElDia(invitaciones: readonly InvitacionParaAvisar[], ahora: Date): InvitacionParaAvisar[] {
  const t = ahora.getTime()
  return invitaciones.filter((i) => {
    const cuando = momentoDelAvisoDeInvitacion(i.creadaEl)
    return Number.isFinite(cuando) && cuando <= t && cuando > t - MS_DIA
  })
}

/** Los alumnos a los que hoy les faltan exactamente 7 o 2 días (el mail sale el día del hito, no todos los días). */
export function alumnosEnUnHitoDeExamen(alumnos: readonly AlumnoParaExamen[], ahora: Date): { alumno: AlumnoParaExamen; fecha: string; dias: number }[] {
  const salida: { alumno: AlumnoParaExamen; fecha: string; dias: number }[] = []
  for (const alumno of alumnos) {
    if (!alumno.href) continue
    const fecha = examenMasCercano(alumno.fechas, ahora)
    if (!fecha) continue
    const dias = diasHasta(fecha, ahora)
    if ((dias === DIAS_DEL_PRIMER_AVISO || dias === DIAS_DEL_SEGUNDO_AVISO) && avisoDeExamenQueCorresponde(dias)) salida.push({ alumno, fecha, dias })
  }
  return salida
}

const primerNombre = (nombre: string) => nombre.trim().split(/\s+/)[0] || nombre

/** Una línea por alumno para el mail: «Juan rinde el viernes · le falta Fracciones». */
export function lineasDeExamen(items: ReturnType<typeof alumnosEnUnHitoDeExamen>): string[] {
  return items.map(({ alumno, fecha, dias }) => {
    const tema = alumno.pendiente ? null : alumno.tema ? temaCorto(alumno.tema) || null : null
    return M.examen.linea(primerNombre(alumno.nombre), cuandoRinde(fecha, dias), tema)
  })
}

/** «Lucía (Matemática 3.º B)». */
export const nombresDeInvitados = (invitaciones: readonly InvitacionParaAvisar[]): string[] =>
  invitaciones.map((i) => `${primerNombre(i.nombre)} (${i.grupoNombre})`)
