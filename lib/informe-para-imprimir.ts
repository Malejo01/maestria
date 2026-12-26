/**
 * O9 · El informe del grupo para imprimir (FASE 4). Puro: arma las tres partes
 * a partir del informe que ya tiene la página del grupo, con el orden y el
 * filtro de la planilla aplicados (los de la URL, M4).
 */
import { assignmentState } from '@/lib/classrooms'
import { fechaCortaAR } from '@/lib/fecha-ar'
import { UMBRAL_TEMA_FLOJO_DEL_GRUPO } from '@/lib/origen-del-tema'
import { ESTADO_INICIAL, type EstadoDePlanilla } from '@/lib/planilla-grupo'
import { INFORME_IMPRESO as T, PAGINA_DEL_GRUPO } from '@/lib/textos'

export interface TemaParaImprimir {
  topicName: string
  accuracy: number
  studentCount: number
}

export interface TareaParaImprimir {
  title: string
  submittedCount: number
  /** EQC8.2 · Los de la tarjeta: con ellos, «N» es el mismo que en pantalla (sin los que llegaron después del vencimiento). */
  pendingCount?: number
  lateCount?: number
  lateGuests?: boolean
  individual?: boolean
  deVarios?: boolean
  destinatariosTotal?: number | null
  sinDestinatariosActivos?: boolean
  tipo?: string
  opensAt?: string | null
}

/** Qué orden y filtro se aplicaron, en palabras (va arriba de la planilla impresa). */
export function descripcionDelEstado(estado: EstadoDePlanilla): string | null {
  const partes: string[] = []
  if (estado.orden !== ESTADO_INICIAL.orden || estado.dir !== ESTADO_INICIAL.dir) {
    partes.push(T.ordenadaPor(T.columnas[estado.orden], estado.dir === 'asc' ? T.ascendente : T.descendente))
  }
  if (estado.filtro !== 'todos') partes.push(T.filtro[estado.filtro])
  if (estado.busqueda.trim()) partes.push(T.busqueda(estado.busqueda.trim()))
  return partes.length ? partes.join(' · ') : null
}

/** Los temas flojos del grupo (debajo del umbral del reporte): porcentaje redondeado y cuántos alumnos. Del más flojo al menos. */
export function temasParaImprimir(temas: readonly TemaParaImprimir[]): string[][] {
  return temas
    .filter((t) => t.accuracy < UMBRAL_TEMA_FLOJO_DEL_GRUPO)
    .sort((a, b) => a.accuracy - b.accuracy || a.topicName.localeCompare(b.topicName))
    .map((t) => [t.topicName, `${Math.round(t.accuracy * 100)} %`, String(t.studentCount)])
}

/**
 * Las tareas del grupo (no las individuales), con cuántos las hicieron sobre cuántos alumnos; la que no abrió, cuándo abre.
 * EQB36.2 · Particular: el encabezado cuenta también las sueltas (EQB33.3b), así que van en la tabla, cada una sobre sus
 * destinatarios, y sin diagnósticos, que el encabezado no cuenta.
 * EQB36.3c · Las que ya no tienen a ningún destinatario en el grupo no van: el papel no tiene acciones.
 */
export function tareasParaImprimir(tareas: readonly TareaParaImprimir[], alumnos: number, ahora: Date = new Date(), particular = false): string[][] {
  return tareas
    .filter((t) => !t.sinDestinatariosActivos && (particular ? t.tipo !== 'diagnostico' : !t.individual))
    .map((t) => {
      const opensAt = t.opensAt ?? null
      if (opensAt && assignmentState({ opensAt, dueAt: null, maxAttempts: null }, 0, ahora) === 'programada') {
        return [t.title, T.abreEl(fechaCortaAR(opensAt))]
      }
      const todos = !particular ? alumnos : t.individual ? 1 : t.deVarios ? (t.destinatariosTotal ?? alumnos) : alumnos
      const tarde = t.lateCount ?? 0
      const de = t.pendingCount === undefined ? todos - tarde : t.submittedCount + t.pendingCount
      if (tarde > 0 && de === 0) return [t.title, PAGINA_DEL_GRUPO.tareas.cuantosEntraronDespues(tarde, t.lateGuests)]
      const cuenta = T.hicieron(t.submittedCount, de)
      return [t.title, tarde > 0 ? T.conTardios(cuenta, PAGINA_DEL_GRUPO.tareas.cuantosEntraronDespues(tarde, t.lateGuests)) : cuenta]
    })
}
