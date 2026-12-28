import { fechaLargaDeDiaAR } from '@/lib/fecha-ar'
import type { TurnoDelCalendario } from '@/lib/instituciones-calendario'
import { AUTODIDACTA_SIN_FECHA as T } from '@/lib/textos'

/** L13.1-a (C336) · La materia sin fecha de examen: cuándo se pregunta «¿Cuándo rendís?» y qué pista se da. Puro. */

/** Solo a una alumna con cuenta y sin fecha: ni en el portal, ni en la vista previa de un docente, ni a una invitada. */
export function mostrarPonerLaFecha({ portal, fechaExamen, vistaPrevia, invitado }: { portal: boolean; fechaExamen: string | null; vistaPrevia: boolean; invitado: boolean }): boolean {
  return !portal && !vistaPrevia && !invitado && !fechaExamen
}

/** La mesa vigente o próxima del instituto como texto. Es una pista: no precarga ni limita la fecha. `hoy` es AAAA-MM-DD. */
export function pistaDeLaMesa(turno: TurnoDelCalendario | null | undefined, hoy: string): string | null {
  if (!turno || turno.tipo !== 'mesa' || turno.hasta < hoy) return null
  return T.mesa(turno.nombre, fechaLargaDeDiaAR(turno.desde), fechaLargaDeDiaAR(turno.hasta))
}
