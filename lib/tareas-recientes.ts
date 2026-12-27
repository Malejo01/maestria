import type { StudentAssignment } from './types'

const UN_DIA_MS = 86_400_000

/** EQD4.3 · Una tarea cerrada que se hizo o venció en las últimas 24 horas: no se pliega. */
export function seCerroHacePoco(tarea: Pick<StudentAssignment, 'state' | 'dueAt' | 'ultimoIntentoEl'>, ahora: Date = new Date()): boolean {
  const reciente = (fecha: string | null | undefined) => {
    const hace = ahora.getTime() - Date.parse(fecha ?? '')
    // Un equipo con el reloj atrasado ve lo recién hecho «en el futuro»: hasta un día de desfase vale.
    return hace >= -UN_DIA_MS && hace < UN_DIA_MS
  }
  return reciente(tarea.ultimoIntentoEl) || (tarea.state === 'vencida' && reciente(tarea.dueAt))
}
