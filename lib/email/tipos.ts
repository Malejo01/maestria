/**
 * Tanda AI · AI1: los tipos de mail al docente y qué preferencia gobierna a cada uno.
 * Puro: sin base ni red.
 */
export const TIPOS_DE_MAIL = ['bienvenida_1', 'bienvenida_2', 'bienvenida_3', 'practico', 'semanal', 'resumen_lunes', 'invitado_sin_entrar', 'examen_cerca'] as const
export type TipoDeMail = (typeof TIPOS_DE_MAIL)[number]

/** Lo que el docente apaga o prende: tres interruptores, no cinco. */
export const PREFERENCIAS = ['bienvenida', 'semanal', 'practico'] as const
export type Preferencia = (typeof PREFERENCIAS)[number]

export function esTipoDeMail(valor: unknown): valor is TipoDeMail {
  return typeof valor === 'string' && (TIPOS_DE_MAIL as readonly string[]).includes(valor)
}

export function esPreferencia(valor: unknown): valor is Preferencia {
  return typeof valor === 'string' && (PREFERENCIAS as readonly string[]).includes(valor)
}

/** Los tres mails de bienvenida comparten un interruptor; los de seguimiento (AY2, AY3) van con el semanal. */
export function preferenciaDe(tipo: TipoDeMail): Preferencia {
  if (tipo === 'resumen_lunes' || tipo === 'invitado_sin_entrar' || tipo === 'examen_cerca') return 'semanal' // AY: comparten el interruptor del resumen semanal
  return tipo === 'practico' || tipo === 'semanal' ? tipo : 'bienvenida'
}

export interface Preferencias {
  bienvenida: boolean
  semanal: boolean
  practico: boolean
  /** Cuándo pidió «No quiero ningún mail» (ISO), o null. */
  bajaTotalEl: string | null
}

/** Sin fila de preferencias, todo está activado. */
export const PREFERENCIAS_POR_DEFECTO: Preferencias = { bienvenida: true, semanal: true, practico: true, bajaTotalEl: null }

/** Si a este docente se le puede mandar este tipo de mail según sus preferencias. */
export function quiereRecibir(prefs: Preferencias, tipo: TipoDeMail): 'si' | 'preferencia_apagada' | 'baja_total' {
  if (prefs.bajaTotalEl) return 'baja_total'
  return prefs[preferenciaDe(tipo)] ? 'si' : 'preferencia_apagada'
}

/** Con los tres interruptores apagados (o con la baja total) no le llega ningún mail. */
export function noLeLlegaNingunMail(prefs: Preferencias): boolean {
  return Boolean(prefs.bajaTotalEl) || !PREFERENCIAS.some((p) => prefs[p])
}
