/**
 * EQE2.2 (G3) · Borrar la cuenta: la regla pura, sin base. La usan la ruta, el servidor y la pantalla.
 */

/** Lo que la persona escribe para confirmar; el servidor la exige en el cuerpo. */
export const PALABRA_DE_BAJA = 'BORRAR'

export type MotivoDeBloqueo = 'admin' | 'pago_pendiente' | 'tiene_pagos' | 'unica_coordinacion'

export interface DatosDelBloqueo {
  esAdmin: boolean
  /** Todas las filas de `pagos` de la persona. */
  pagos: number
  /** Las que están en `pendiente`. */
  pagosPendientes: number
  /** `pagos.user_id` admite NULL: los pagos se pueden conservar sin la persona. */
  pagosSeConservan: boolean
  /** Es la única coordinación de algún instituto. */
  unicaCoordinacion: boolean
}

/** Los motivos que frenan el borrado, en el orden en que se avisan. Un pago pendiente frena siempre. */
export function bloqueosDeBaja(d: DatosDelBloqueo): MotivoDeBloqueo[] {
  const motivos: MotivoDeBloqueo[] = []
  if (d.esAdmin) motivos.push('admin')
  if (d.pagosPendientes > 0) motivos.push('pago_pendiente')
  if (d.pagos > 0 && !d.pagosSeConservan) motivos.push('tiene_pagos')
  if (d.unicaCoordinacion) motivos.push('unica_coordinacion')
  return motivos
}

export interface LoQueSePierde {
  docente: {
    materias: number
    tareas: number
    grupos: number
    cursosDelInstituto: number
    alumnos: number
    /** Intentos de sus alumnos con cuenta en esos grupos: los conservan ellos. */
    intentosDeAlumnos: number
    /** Los de quienes entraron sin cuenta: sin el grupo no tienen dónde verlos. */
    intentosDeInvitados: number
  }
  alumno: {
    tareasEntregadas: number
    intentos: number
    materiasPersonales: number
    grupos: number
  }
  /** Un plan o un pase pago que hoy está vigente. */
  planVigente: { hasta: string | null } | null
  /** Con la 087: el consumo de IA queda, sin la persona. */
  consumoSeConserva?: boolean
  /** EQE5.1 (J6) · La 088 está: los beneficios ya usados no vuelven con otra cuenta, y se dice. */
  beneficiosSeConservan?: boolean
}

export const hayAlgo = (cuenta: Record<string, number>): boolean => Object.values(cuenta).some((n) => n > 0)
