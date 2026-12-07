/**
 * Tanda AY · AY2 y AY3 — Los mails opcionales de seguimiento al docente
 * (puros). Sólo al docente: nunca se le escribe al alumno. Salen una vez por
 * día como mucho, dentro de /api/cron/mails-docente, y están apagados por
 * defecto: hace falta MAESTRIA_MAILS_ACTIVOS=1 y la variable de cada tipo.
 */
import { etiquetarNombres } from '@/lib/nombres-cortos'
import { avisoDeExamenQueCorresponde, cuandoRinde, examenMasCercano, momentoDelAvisoDeInvitacion, DIAS_DEL_PRIMER_AVISO, DIAS_DEL_SEGUNDO_AVISO, type AlumnoParaExamen, type InvitacionParaAvisar } from '@/lib/avisos-ay'
import { temaCorto } from '@/lib/alumnos-docente'
import { diasHasta, hoyArgentino } from '@/lib/preparacion'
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

/** Las 00:00 de hoy en Argentina, en ms. */
export const inicioDelDiaArgentino = (ahora: Date): number => new Date(`${hoyArgentino(ahora)}T00:00:00-03:00`).getTime()

/**
 * Las invitaciones que cumplieron 48 h DURANTE EL DÍA ARGENTINO ANTERIOR (de las 00:00 de ayer a las
 * 00:00 de hoy). La ventana está anclada al calendario y no a la hora del cron: aunque el cron corra
 * más tarde o más temprano, cada invitación entra en exactamente un mail (el de la mañana siguiente).
 */
export function invitacionesQueCumplieronEnElDia(invitaciones: readonly InvitacionParaAvisar[], ahora: Date): InvitacionParaAvisar[] {
  const hoy = inicioDelDiaArgentino(ahora)
  return invitaciones.filter((i) => {
    const cuando = momentoDelAvisoDeInvitacion(i.creadaEl)
    return Number.isFinite(cuando) && cuando >= hoy - MS_DIA && cuando < hoy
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

/** Una línea por alumno para el mail: «Juan rinde el viernes · le falta Fracciones». */
export function lineasDeExamen(items: ReturnType<typeof alumnosEnUnHitoDeExamen>): string[] {
  // Como en la campanita: dos con el mismo nombre de pila se distinguen (y a nadie se le quita su línea).
  const etiquetas = etiquetarNombres(items.map((it) => ({ nombre: it.alumno.nombre, clave: it.alumno.clave, it })), { juntar: false })
  return etiquetas.map(({ etiqueta, items: [{ it: { alumno, fecha, dias } }] }) => {
    const tema = alumno.pendiente ? null : alumno.tema ? temaCorto(alumno.tema) || null : null
    return M.examen.linea(etiqueta, cuandoRinde(fecha, dias), tema)
  })
}

/** «Lucía (Matemática 3.º B)». */
export const nombresDeInvitados = (invitaciones: readonly InvitacionParaAvisar[]): string[] =>
  etiquetarNombres(invitaciones.map((i) => ({ nombre: i.nombre, grupo: i.grupoNombre, clave: `invitacion-${i.id}` })), { juntar: true, siempreGrupo: true }).map((x) => x.etiqueta)
