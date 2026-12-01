/**
 * Tanda AI · AI2 — La bienvenida en 3 mails: la regla (quién recibe cuál).
 * Pura: los datos los trae lib/mails-bienvenida-server.ts.
 *
 *   1. Al pasar a DOCENTE (no pasa por acá: sale del PATCH del perfil).
 *   2. Día 2 o más desde el alta, y todavía no cargó una materia.
 *   3. Día 5 o más, cargó una materia y ningún alumno practicó.
 *
 * Se evalúa en el momento: apenas el docente hace lo que el mail pide, el mail
 * deja de corresponder. Y no se les escribe a las altas de hace más de 14 días,
 * para no mandarle a toda la base vieja el día que se prende.
 */
export const DIA_DEL_MAIL_2 = 2
export const DIA_DEL_MAIL_3 = 5
export const DIAS_DE_VENTANA = 14
export const TOPE_POR_DEFECTO = 200
/** Tope aparte del de mails: cuántos docentes revisa una corrida como máximo (cada uno cuesta unas consultas). */
export const MAX_CANDIDATOS_REVISADOS = 2000

const MS_POR_DIA = 86_400_000

export interface DatosDeBienvenida {
  /** users.created_at */
  altaEl: Date | string
  ahora: Date
  /** Tiene una materia propia activa (misma definición que el arranque guiado). */
  cargoMateria: boolean
  /** Alumnos distintos que practicaron en sus grupos. */
  alumnosQuePracticaron: number
  /** Cuenta de prueba (esDocenteDePrueba). */
  esDePrueba: boolean
  /** Fuera de producción real y con MAESTRIA_MAILS_DESTINO_PRUEBA: las cuentas de prueba sí entran (el mail va a delivered@resend.dev). */
  destinoDePrueba: boolean
}

/** Días enteros desde el alta; null si la fecha no sirve. */
export function diasDesdeElAlta(altaEl: Date | string, ahora: Date): number | null {
  const alta = (altaEl instanceof Date ? altaEl : new Date(altaEl)).getTime()
  if (!Number.isFinite(alta)) return null
  return Math.floor((ahora.getTime() - alta) / MS_POR_DIA)
}

export function mailDeBienvenidaQueCorresponde(d: DatosDeBienvenida): 'bienvenida_2' | 'bienvenida_3' | null {
  if (d.esDePrueba && !d.destinoDePrueba) return null
  const dias = diasDesdeElAlta(d.altaEl, d.ahora)
  if (dias === null || dias < DIA_DEL_MAIL_2 || dias > DIAS_DE_VENTANA) return null
  if (!d.cargoMateria) return 'bienvenida_2'
  if (dias >= DIA_DEL_MAIL_3 && d.alumnosQuePracticaron === 0) return 'bienvenida_3'
  return null
}

/**
 * Mail 1: sólo si el rol CAMBIA a DOCENTE (o es una cuenta recién creada, sin rol)
 * y el alta es reciente (la misma ventana de 14 días que los mails 2 y 3). Un
 * PATCH repetido de un docente, o un docente viejo que pasa por el cambio de rol,
 * no recibe «Tu primer paso».
 */
export function correspondeLaBienvenida1(d: { rolPrevio: string | null; altaEl: Date | string; ahora: Date }): boolean {
  if (d.rolPrevio === 'DOCENTE') return false
  const dias = diasDesdeElAlta(d.altaEl, d.ahora)
  return dias !== null && dias >= 0 && dias <= DIAS_DE_VENTANA
}

/** `MAESTRIA_MAILS_TOPE_CORRIDA`: entero positivo, o 200. */
export function topeDeLaCorrida(valor: string | undefined): number {
  const n = Number(valor)
  return Number.isInteger(n) && n > 0 ? n : TOPE_POR_DEFECTO
}

/** `?ahora=<ISO>` del cron: sólo se acepta fuera de producción real. */
export function ahoraDelPedido(parametro: string | null, produccionReal: boolean, real: Date): Date {
  if (produccionReal || !parametro) return real
  const t = new Date(parametro)
  return Number.isFinite(t.getTime()) ? t : real
}

export interface ResumenDeTipo {
  enviados: number
  omitidos: number
  errores: number
}
