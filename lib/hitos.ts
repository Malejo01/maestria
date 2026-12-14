import type { Canal } from '@/lib/origen'

/**
 * Tanda AW · AW1 — Los hitos de activación del docente. Puro (lo usan el
 * servidor que los marca, el script que los reconstruye y el embudo de AW2).
 *
 * `registro` se marca para todo usuario nuevo con cuenta (todavía no tiene rol: la cookie
 * de origen hay que capturarla a tiempo), así que también hay filas de alumnos. QUIEN LEE
 * EL EMBUDO (AW2) FILTRA `users.role = 'DOCENTE'`.
 *
 * Un hito ocurre UNA vez por docente (clave primaria `user_id, hito` en la 064):
 * el primero que llega gana y la fecha no se mueve.
 *   registro         → se registró (guarda el canal y las UTM)
 *   primera_materia  → su primera materia propia (ni de ejemplo ni personal)
 *   primer_alumno    → el primer alumno en un grupo suyo (no de ejemplo)
 *   primera_tarea    → la primera tarea que manda
 *   primera_entrega  → el primer alumno que la entrega
 *   activado         → el criterio de `estaActivado` (lib/criterio-de-verificacion.ts)
 *   primer_pago      → su primer pago aprobado
 */

export const HITOS = ['registro', 'primera_materia', 'primer_alumno', 'primera_tarea', 'primera_entrega', 'activado', 'primer_pago'] as const
export type Hito = (typeof HITOS)[number]

export const esHito = (v: unknown): v is Hito => typeof v === 'string' && (HITOS as readonly string[]).includes(v)

export const NOMBRE_DEL_HITO: Record<Hito, string> = {
  registro: 'Se registró',
  primera_materia: 'Creó su primera materia',
  primer_alumno: 'Tuvo su primer alumno',
  primera_tarea: 'Mandó su primera tarea',
  primera_entrega: 'Recibió su primera entrega',
  activado: 'Quedó activado',
  primer_pago: 'Hizo su primer pago',
}

/** Lo que pasa en la app y a qué hito corresponde. */
export const EVENTO_A_HITO = {
  usuario_registrado: 'registro',
  materia_creada: 'primera_materia',
  alumno_agregado: 'primer_alumno',
  tarea_creada: 'primera_tarea',
  entrega_recibida: 'primera_entrega',
  criterio_cumplido: 'activado',
  pago_aprobado: 'primer_pago',
} as const satisfies Record<string, Hito>
export type EventoDeHito = keyof typeof EVENTO_A_HITO

/** El hito de un evento. */
export const hitoDelEvento = (evento: EventoDeHito): Hito => EVENTO_A_HITO[evento]

/**
 * Quién NO genera hitos: los admins (`ADMIN_EMAILS`), los invitados (sin cuenta)
 * y los usuarios de ejemplo; y tampoco lo que ocurre en datos de ejemplo (una
 * materia, un grupo o un alumno de ejemplo no cuentan para nadie).
 */
export interface QuienGeneraUnHito {
  esAdmin: boolean
  esInvitado: boolean
  /** El usuario mismo es de ejemplo (`users.ejemplo`, si la columna existe). */
  esEjemplo: boolean
  /** El rol guardado. Salvo `registro` (todavía sin rol elegido), sólo los docentes generan hitos. */
  rol: string | null
  /** Lo que disparó el hito es un dato de ejemplo (materia o grupo de ejemplo, alumno de ejemplo). */
  datoDeEjemplo?: boolean
}

export function generaHitos(q: QuienGeneraUnHito, hito: Hito): boolean {
  if (q.esAdmin || q.esInvitado || q.esEjemplo || q.datoDeEjemplo) return false
  // `registro` es anterior a elegir rol: todavía nadie sabe si va a ser docente (AW2 filtra por rol al leer).
  if (hito === 'registro') return true
  return q.rol === 'DOCENTE'
}

/** La cookie del aviso de cookies y el valor que cuenta como «aceptó» (AW3 la unifica con la suya). */
export const COOKIE_DE_CONSENTIMIENTO = 'maestria_cookies'
export const VALOR_DE_CONSENTIMIENTO = 'si'

/** Sólo `si` es un consentimiento: rechazar, vacío o cualquier otra cosa no lo es. */
export const consentimientoDeLaCookie = (valor: string | null | undefined): boolean => valor?.trim() === VALOR_DE_CONSENTIMIENTO

/** Lo que la fila `registro` guarda del origen. */
export interface DatosDeRegistro {
  canal: Canal | null
  ref: string | null
  utmSource: string | null
  utmMedium: string | null
  utmCampaign: string | null
  /** BF3 (migración 067). */
  utmContent: string | null
}

export const SIN_DATOS_DE_REGISTRO: DatosDeRegistro = { canal: null, ref: null, utmSource: null, utmMedium: null, utmCampaign: null, utmContent: null }

/** De la cookie de origen a lo que va en la fila (el anuncio `AD-…` viaja en `ref`, como en `users.origen_ref`). */
export function datosDeRegistroDeLaCookie(o: {
  origen?: Canal | null
  ref?: string | null
  campana?: string
  utmSource?: string
  utmMedium?: string
  utmCampaign?: string
  utmContent?: string
} | null): DatosDeRegistro {
  if (!o) return SIN_DATOS_DE_REGISTRO
  return {
    canal: o.origen ?? null,
    ref: o.campana ?? o.ref ?? null,
    utmSource: o.utmSource ?? null,
    utmMedium: o.utmMedium ?? null,
    utmCampaign: o.utmCampaign ?? null,
    utmContent: o.utmContent ?? null,
  }
}
