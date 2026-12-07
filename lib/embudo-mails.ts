import { esDocenteDePrueba } from '@/lib/aviso-semanal'
import { TIPOS_DE_MAIL, type TipoDeMail } from '@/lib/email/tipos'

/**
 * AI5 · Medición de los mails del embudo (puro). Por tipo: cuántos se mandaron,
 * omitieron o fallaron, cuántos se abrieron y cuántos docentes hicieron lo que
 * el mail pedía dentro de las 48 h. Sólo conteos: nada de datos personales.
 */
// Una sola lista de tipos: la de la puerta (lib/email/tipos.ts). Un tipo nuevo ahí pide su rótulo en textos.ts.
export { TIPOS_DE_MAIL }
export type { TipoDeMail }

export const VENTANA_DE_ACCION_HORAS = 48

export interface MailRegistrado {
  userId: string
  nombre?: string | null
  tipo: string
  estado: string
  creadoEl: string | Date
  abiertoEl: string | Date | null
}

/** Fechas de lo que hizo cada docente (ya sin lo de ejemplo ni lo personal). */
export interface AccionesDelDocente {
  /** Cuando cargó una materia con unidades. */
  materias: (string | Date)[]
  /** Cuando un alumno suyo completó un intento. */
  intentos: (string | Date)[]
  /** Cuando creó una tarea. */
  tareas: (string | Date)[]
}

export interface FilaDeMails {
  tipo: TipoDeMail
  enviados: number
  conError: number
  abiertos: number
  /** De los enviados, los que hicieron la acción dentro de las 48 h. */
  conAccion: number
}

/** Las preferencias de un docente (tabla `mails_preferencias`). */
export interface PreferenciasRegistradas {
  userId: string
  nombre?: string | null
  bienvenida: boolean
  semanal: boolean
  practico: boolean
  bajaTotalEl: string | Date | null
}

export interface BajasDeMails {
  bienvenida: number
  semanal: number
  practico: number
  todo: number
}

export interface ResumenDeMails {
  filas: FilaDeMails[]
  bajas: BajasDeMails
  /** Si algún mail tiene `abierto_el`; si no, Resend todavía no informa aperturas. */
  hayAperturas: boolean
  total: number
}

/** Qué fechas cuentan como «hizo lo que pedía el mail» según el tipo. */
export function accionDelTipo(tipo: TipoDeMail): keyof AccionesDelDocente {
  if (tipo === 'bienvenida_1' || tipo === 'bienvenida_2') return 'materias'
  // AY: el resumen del lunes y el examen cerca piden mandar práctica (una tarea); los invitados, que sus alumnos practiquen.
  if (tipo === 'semanal' || tipo === 'resumen_lunes' || tipo === 'examen_cerca') return 'tareas'
  return 'intentos'
}

const ms = (v: string | Date) => new Date(v).getTime()

/**
 * ¿Alguna de las fechas cae después del momento del mail y hasta 48 h exactas más
 * tarde? Estricto al inicio: el intento que disparó el mail (terminó antes o en el
 * mismo instante) no cuenta como acción.
 */
export function hizoLaAccionEnLaVentana(desde: string | Date, fechas: (string | Date)[] | undefined): boolean {
  const inicio = ms(desde)
  if (Number.isNaN(inicio)) return false
  const fin = inicio + VENTANA_DE_ACCION_HORAS * 3_600_000
  return (fechas ?? []).some((f) => {
    const t = ms(f)
    return !Number.isNaN(t) && t > inicio && t <= fin
  })
}

/** Cuántos docentes reales apagaron cada mail o pidieron «ningún mail». */
export function contarBajas(prefs: PreferenciasRegistradas[]): BajasDeMails {
  const reales = prefs.filter((p) => !esDocenteDePrueba({ id: p.userId, nombre: p.nombre }))
  return {
    bienvenida: reales.filter((p) => !p.bienvenida).length,
    semanal: reales.filter((p) => !p.semanal).length,
    practico: reales.filter((p) => !p.practico).length,
    todo: reales.filter((p) => p.bajaTotalEl).length,
  }
}

export function resumirMails(mails: MailRegistrado[], acciones: Map<string, AccionesDelDocente>, prefs: PreferenciasRegistradas[] = []): ResumenDeMails {
  const reales = mails.filter((m) => !esDocenteDePrueba({ id: m.userId, nombre: m.nombre }))
  const filas: FilaDeMails[] = TIPOS_DE_MAIL.map((tipo) => {
    const deTipo = reales.filter((m) => m.tipo === tipo)
    const enviados = deTipo.filter((m) => m.estado === 'enviado')
    return {
      tipo,
      enviados: enviados.length,
      conError: deTipo.filter((m) => m.estado === 'error').length,
      abiertos: enviados.filter((m) => m.abiertoEl).length,
      conAccion: enviados.filter((m) => hizoLaAccionEnLaVentana(m.creadoEl, acciones.get(m.userId)?.[accionDelTipo(tipo)])).length,
    }
  })
  return {
    filas,
    bajas: contarBajas(prefs),
    hayAperturas: reales.some((m) => m.abiertoEl),
    total: filas.reduce((s, f) => s + f.enviados + f.conError, 0),
  }
}

/** «40 %» o «—» si no hay con qué dividir. */
export function porcentajeDe(parte: number, total: number): string {
  if (total <= 0) return '—'
  return `${Math.round((parte / total) * 100)} %`
}
