/**
 * Tanda AS · AS6. Qué botones lleva la cabecera de un grupo y cuál es el principal.
 *
 * Mientras el grupo no tiene ningún diagnóstico, lo primero es armarlo; con al
 * menos uno, o con tareas ya mandadas (C561), lo que se hace todos los días es mandar tareas. «Cerrar grupo» no
 * está acá: vive en «Más acciones», con confirmación.
 */
export type AccionDelGrupo = 'armar' | 'mandar'

export interface EstadoDelGrupo {
  abierto: boolean
  /** Ya se leyeron los diagnósticos del grupo. Antes no se dibuja ninguno: sin salto del principal. */
  cargado: boolean
  /** El docente puede armar un diagnóstico en este grupo (plan y materia lo permiten). */
  puedeArmarDiagnostico: boolean
  cantidadDeDiagnosticos: number
  /** C561 · Las tareas ya mandadas a todo el grupo. */
  cantidadDeTareas: number
}

export function botonesDelGrupo(estado: EstadoDelGrupo): { accion: AccionDelGrupo; principal: boolean }[] {
  if (!estado.abierto || !estado.cargado) return []
  if (!estado.puedeArmarDiagnostico) return [{ accion: 'mandar', principal: true }]
  if (estado.cantidadDeDiagnosticos === 0 && estado.cantidadDeTareas === 0) {
    return [
      { accion: 'armar', principal: true },
      { accion: 'mandar', principal: false },
    ]
  }
  return [
    { accion: 'mandar', principal: true },
    { accion: 'armar', principal: false },
  ]
}
